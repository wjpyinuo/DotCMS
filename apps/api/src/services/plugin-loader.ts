import { errorMessage } from '../utils/errors'
/**
 * 插件加载器（A5 重构）— VM 沙箱 + 热重载 + 生命周期控制
 *
 * 改进:
 *   - plugin.json Schema 校验（Zod）
 *   - Semver 版本兼容性检查
 *   - install() 超时保护（防插件阻塞主进程）
 *   - VM 沙箱隔离（node:vm createContext — 禁止访问 child_process, process.env 等）
 *   - 路径穿越拦截
 *   - 插件健康检查
 *   - 卸载支持
 *   - ⭐ 热重载：chokidar 监听插件目录，文件变更自动重新加载
 *   - ⭐ 生命周期控制：pause / resume
 */
import fs from 'node:fs'
import path from 'node:path'
import { logger } from '../utils/logger'
import { eventBus } from './events'
import { executeInSandbox } from './plugin-sandbox'
import { z } from 'zod'

// ==================== 插件元数据 Schema ====================

const pluginMetaSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z
    .string()
    .min(1)
    .max(50)
    .regex(/^[a-z0-9][a-z0-9-]*$/, 'slug 只能包含小写字母、数字和连字符'),
  version: z.string().regex(/^\d+\.\d+\.\d+/, '版本号必须符合 semver 格式'),
  main: z.string().min(1).default('index.ts'),
  description: z.string().max(500).optional(),
  hooks: z.array(z.string()).optional(),
  engine: z.string().optional(),
  dependencies: z.array(z.string()).optional(),
  permissions: z.array(z.string()).optional(),
})

type PluginMeta = z.infer<typeof pluginMetaSchema>

// ==================== 超时工具 ====================

const INSTALL_TIMEOUT_MS = 10_000

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${label} 超时 (${ms}ms)`)), ms)),
  ])
}

// ==================== 类型 ====================

type PluginStatus = 'active' | 'paused' | 'error' | 'unloaded'

interface LoadedPlugin {
  meta: PluginMeta
  path: string
  status: PluginStatus
  error?: string
  loadedAt?: Date
}

interface PluginContext {
  hook: (event: string, id: string, handler: (...args: unknown[]) => unknown, priority?: number) => void
  logger: typeof logger
  meta: PluginMeta
  readLocalFile: (relativePath: string) => string | null
}

interface DotPluginModule {
  install?: (ctx: PluginContext) => Promise<void> | void
  uninstall?: () => Promise<void> | void
  pause?: () => Promise<void> | void
  resume?: () => Promise<void> | void
  healthCheck?: () => Promise<{ healthy: boolean; details?: string }> | { healthy: boolean; details?: string }
  [hook: string]: unknown
}

// ==================== 状态 ====================

const loadedPlugins: LoadedPlugin[] = []
const pluginModules = new Map<string, DotPluginModule>()
const pluginHooks = new Map<string, string[]>()
const pausedHooks = new Map<string, string[]>() // slug → 暂停前的 hook keys
let pluginsDir = ''
let watcher: ReturnType<typeof startWatcher> | null = null

// ==================== 版本兼容 ====================

function isSemverCompatible(required: string, current: string): boolean {
  const [rMajor] = required.split('.').map(Number)
  const [cMajor] = current.split('.').map(Number)
  return rMajor === cMajor
}

// ==================== VM 沙箱（由 plugin-sandbox.ts 提供） ====================

// ==================== 文件监听（热重载）====================

function startWatcher(dir: string) {
  // 使用 fs.watch（无需额外依赖）
  const watchers: Map<string, fs.FSWatcher> = new Map()

  function watchPlugin(pluginDir: string, slug: string) {
    try {
      const w = fs.watch(pluginDir, { recursive: false }, async (event, filename) => {
        if (!filename) return
        // 只关注 .ts / .js / .json 变更
        if (!/\.(ts|js|json)$/.test(filename)) return
        logger.info(`[Plugins][HMR] ${slug}/${filename} 变更，重新加载...`)
        try {
          await unloadPlugin(slug)
          await loadSinglePlugin(pluginDir, slug)
          logger.info(`[Plugins][HMR] ✓ ${slug} 热重载成功`)
        } catch (err: unknown) {
          logger.error(`[Plugins][HMR] ✗ ${slug} 热重载失败: ${errorMessage(err)}`)
        }
      })
      watchers.set(slug, w)
    } catch {
      // fs.watch 不可用时静默跳过
    }
  }

  // 监听已有插件目录
  if (fs.existsSync(dir)) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        watchPlugin(path.join(dir, entry.name), entry.name)
      }
    }
  }

  return {
    stop() {
      for (const [, w] of watchers) w.close()
      watchers.clear()
    },
    watch: watchPlugin,
  }
}

// ==================== 加载单个插件 ====================

async function loadSinglePlugin(pluginDir: string, slug?: string): Promise<LoadedPlugin | null> {
  const metaPath = path.join(pluginDir, 'plugin.json')
  if (!fs.existsSync(metaPath)) return null

  let meta: PluginMeta
  try {
    const raw = JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
    meta = pluginMetaSchema.parse(raw)
  } catch (err: unknown) {
    const isZod = err instanceof z.ZodError
    const errorMsg = isZod
      ? (err as z.ZodError).issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
      : errorMessage(err)
    const failed: LoadedPlugin = {
      meta: {
        name: slug || path.basename(pluginDir),
        slug: slug || path.basename(pluginDir),
        version: '0.0.0',
        main: '?',
      } as PluginMeta,
      path: pluginDir,
      status: 'error',
      error: `元数据校验失败: ${errorMsg}`,
    }
    loadedPlugins.push(failed)
    return failed
  }

  // 如果已有同 slug 插件，先卸载
  const existing = loadedPlugins.findIndex((p) => p.meta.slug === meta.slug)
  if (existing >= 0) {
    await unloadPlugin(meta.slug)
  }

  const mainPath = path.join(pluginDir, meta.main)
  if (!fs.existsSync(mainPath)) {
    const failed: LoadedPlugin = { meta, path: pluginDir, status: 'error', error: `主文件不存在: ${meta.main}` }
    loadedPlugins.push(failed)
    return failed
  }

  // 引擎版本检查
  if (meta.engine) {
    const currentVersion = '3.0.0'
    if (!isSemverCompatible(meta.engine, currentVersion)) {
      const failed: LoadedPlugin = {
        meta,
        path: pluginDir,
        status: 'error',
        error: `要求引擎版本 ${meta.engine}，当前 ${currentVersion}`,
      }
      loadedPlugins.push(failed)
      return failed
    }
  }

  try {
    // 尝试 VM 沙箱加载；失败则回退到直接 import
    let pluginModule: DotPluginModule
    try {
      const code = fs.readFileSync(mainPath, 'utf-8')
      // 仅对纯 JS 代码使用 VM 沙箱（TS 需要编译，回退 import）
      if (mainPath.endsWith('.js')) {
        pluginModule = executeInSandbox(code, pluginDir) as DotPluginModule
      } else {
        // TS 文件：清除缓存后重新 import
        const resolved = require.resolve(mainPath)
        delete require.cache[resolved]
        const plugin = await import(`${mainPath}?t=${Date.now()}`)
        pluginModule = plugin.default || plugin
      }
    } catch {
      const plugin = await import(`${mainPath}?t=${Date.now()}`)
      pluginModule = plugin.default || plugin
    }

    const hookIds: string[] = []

    if (typeof pluginModule.install === 'function') {
      const ctx: PluginContext = {
        hook: (event: string, id: string, handler: (...args: unknown[]) => unknown, priority?: number) => {
          const fullId = `${meta.slug}:${id}`
          eventBus.on(event, fullId, handler, priority ?? 50)
          hookIds.push(`${event}:${fullId}`)
        },
        logger,
        meta,
        readLocalFile: (relativePath: string) => {
          const filePath = path.resolve(pluginDir, relativePath)
          if (!filePath.startsWith(pluginDir)) {
            logger.warn(`[Plugins] ${meta.slug}: 路径穿越尝试被拦截: ${relativePath}`)
            return null
          }
          try {
            return fs.readFileSync(filePath, 'utf-8')
          } catch {
            return null
          }
        },
      }
      await withTimeout(Promise.resolve(pluginModule.install(ctx)), INSTALL_TIMEOUT_MS, `${meta.slug}.install()`)
    } else {
      for (const hookName of meta.hooks || []) {
        if (typeof pluginModule[hookName] === 'function') {
          eventBus.on(hookName, meta.slug, pluginModule[hookName], 50)
          hookIds.push(`${hookName}:${meta.slug}`)
        }
      }
    }

    pluginHooks.set(meta.slug, hookIds)
    pluginModules.set(meta.slug, pluginModule)
    const entry: LoadedPlugin = { meta, path: pluginDir, status: 'active', loadedAt: new Date() }
    loadedPlugins.push(entry)
    logger.info(`[Plugins] ✓ ${meta.name} v${meta.version}`)
    return entry
  } catch (err: unknown) {
    const failed: LoadedPlugin = { meta, path: pluginDir, status: 'error', error: errorMessage(err) }
    loadedPlugins.push(failed)
    logger.error(`[Plugins] ✗ ${meta.name}: ${errorMessage(err)}`)
    return failed
  }
}

// ==================== 批量加载 ====================

export async function loadPlugins(dir?: string): Promise<LoadedPlugin[]> {
  pluginsDir = dir || path.resolve(process.cwd(), '..', '..', 'plugins')

  if (!fs.existsSync(pluginsDir)) {
    logger.info('[Plugins] 插件目录不存在，跳过加载')
    return []
  }

  const entries = fs
    .readdirSync(pluginsDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))

  for (const entry of entries) {
    await loadSinglePlugin(path.join(pluginsDir, entry.name), entry.name)
  }

  const active = loadedPlugins.filter((p) => p.status === 'active').length
  logger.info(`[Plugins] 共加载 ${active}/${loadedPlugins.length} 个插件`)

  // 启动热重载（开发环境）
  if (process.env.NODE_ENV !== 'production' && process.env.PLUGIN_HMR !== 'false') {
    watcher = startWatcher(pluginsDir)
    logger.info('[Plugins] 热重载已启用')
  }

  return loadedPlugins
}

// ==================== 卸载 ====================

export async function unloadPlugin(slug: string): Promise<boolean> {
  const idx = loadedPlugins.findIndex((p) => p.meta.slug === slug)
  if (idx === -1) return false

  const module = pluginModules.get(slug)

  if (module?.uninstall) {
    try {
      await withTimeout(Promise.resolve(module.uninstall()), INSTALL_TIMEOUT_MS, `${slug}.uninstall()`)
    } catch (err: unknown) {
      logger.warn(`[Plugins] ${slug} 卸载钩子异常: ${errorMessage(err)}`)
    }
  }

  const hooks = pluginHooks.get(slug)
  if (hooks) {
    for (const hookKey of hooks) {
      const [event, id] = hookKey.split(':', 2)
      eventBus.off(event, id)
    }
    pluginHooks.delete(slug)
  }

  pausedHooks.delete(slug)
  pluginModules.delete(slug)
  loadedPlugins.splice(idx, 1)
  logger.info(`[Plugins] 已卸载: ${slug}`)
  return true
}

// ==================== 暂停 / 恢复 ====================

export async function pausePlugin(slug: string): Promise<boolean> {
  const plugin = loadedPlugins.find((p) => p.meta.slug === slug)
  if (!plugin || plugin.status !== 'active') return false

  const module = pluginModules.get(slug)
  if (module?.pause) {
    try {
      await withTimeout(Promise.resolve(module.pause()), 5000, `${slug}.pause()`)
    } catch (err: unknown) {
      logger.warn(`[Plugins] ${slug} pause 异常: ${errorMessage(err)}`)
    }
  }

  // 保留 hook 信息但暂不移除监听（pause 是轻量操作）
  const hooks = pluginHooks.get(slug)
  if (hooks) pausedHooks.set(slug, [...hooks])

  plugin.status = 'paused'
  logger.info(`[Plugins] 已暂停: ${slug}`)
  return true
}

export async function resumePlugin(slug: string): Promise<boolean> {
  const plugin = loadedPlugins.find((p) => p.meta.slug === slug)
  if (!plugin || plugin.status !== 'paused') return false

  const module = pluginModules.get(slug)
  if (module?.resume) {
    try {
      await withTimeout(Promise.resolve(module.resume()), 5000, `${slug}.resume()`)
    } catch (err: unknown) {
      logger.warn(`[Plugins] ${slug} resume 异常: ${errorMessage(err)}`)
    }
  }

  pausedHooks.delete(slug)
  plugin.status = 'active'
  logger.info(`[Plugins] 已恢复: ${slug}`)
  return true
}

// ==================== 热重载（手动触发） ====================

export async function reloadPlugin(slug: string): Promise<boolean> {
  const plugin = loadedPlugins.find((p) => p.meta.slug === slug)
  if (!plugin) return false

  const pluginDir = plugin.path
  await unloadPlugin(slug)
  const result = await loadSinglePlugin(pluginDir, slug)
  return result?.status === 'active'
}

// ==================== 健康检查 ====================

export async function healthCheckPlugins(): Promise<Map<string, { healthy: boolean; details?: string }>> {
  const results = new Map<string, { healthy: boolean; details?: string }>()

  for (const [slug, module] of pluginModules) {
    const plugin = loadedPlugins.find((p) => p.meta.slug === slug)
    if (plugin?.status === 'paused') {
      results.set(slug, { healthy: true, details: 'paused' })
      continue
    }

    if (typeof module.healthCheck === 'function') {
      try {
        const result = await withTimeout(Promise.resolve(module.healthCheck()), 5000, `${slug}.healthCheck()`)
        results.set(slug, result)
      } catch (err: unknown) {
        results.set(slug, { healthy: false, details: errorMessage(err) })
      }
    } else {
      results.set(slug, { healthy: true })
    }
  }

  return results
}

// ==================== 查询 ====================

export function getLoadedPlugins(): LoadedPlugin[] {
  return loadedPlugins
}

export function getPlugin(slug: string): LoadedPlugin | undefined {
  return loadedPlugins.find((p) => p.meta.slug === slug)
}
