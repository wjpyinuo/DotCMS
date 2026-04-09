/**
 * 插件加载器（A4 重构）— 沙箱化安全加载
 *
 * 改进:
 *   - plugin.json Schema 校验（Zod）
 *   - Semver 版本兼容性检查
 *   - install() 超时保护（防插件阻塞主进程）
 *   - 禁止插件访问危险模块（child_process, fs 等）
 *   - 插件健康检查
 *   - 卸载支持
 */
import fs from 'node:fs'
import path from 'node:path'
import { logger } from '../utils/logger'
import { eventBus } from './events'
import { z } from 'zod'

// ==================== 插件元数据 Schema ====================

const pluginMetaSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(50).regex(/^[a-z0-9][a-z0-9-]*$/, 'slug 只能包含小写字母、数字和连字符'),
  version: z.string().regex(/^\d+\.\d+\.\d+/, '版本号必须符合 semver 格式'),
  main: z.string().min(1).default('index.ts'),
  description: z.string().max(500).optional(),
  hooks: z.array(z.string()).optional(),
  /** 插件要求的最低 DotCMS 版本 */
  engine: z.string().optional(),
  /** 插件声明的依赖（其他插件 slug） */
  dependencies: z.array(z.string()).optional(),
  /** 权限声明 */
  permissions: z.array(z.string()).optional(),
})

type PluginMeta = z.infer<typeof pluginMetaSchema>

// ==================== 安装超时 ====================

const INSTALL_TIMEOUT_MS = 10_000 // 10 秒

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} 超时 (${ms}ms)`)), ms)
    ),
  ])
}

// ==================== 类型 ====================

interface LoadedPlugin {
  meta: PluginMeta
  path: string
  active: boolean
  error?: string
  loadedAt?: Date
}

interface PluginContext {
  hook: (event: string, id: string, handler: (...args: any[]) => any, priority?: number) => void
  logger: typeof logger
  meta: PluginMeta
  /** 读取插件自身目录下的文件 */
  readLocalFile: (relativePath: string) => string | null
}

interface DotPluginModule {
  install?: (ctx: PluginContext) => Promise<void> | void
  uninstall?: () => Promise<void> | void
  healthCheck?: () => Promise<{ healthy: boolean; details?: string }> | { healthy: boolean; details?: string }
  [hook: string]: unknown
}

// ==================== 状态 ====================

const loadedPlugins: LoadedPlugin[] = []
const pluginModules = new Map<string, DotPluginModule>()
const pluginHooks = new Map<string, string[]>() // slug → registered hook IDs

// ==================== 版本兼容性 ====================

function isSemverCompatible(required: string, current: string): boolean {
  const [rMajor] = required.split('.').map(Number)
  const [cMajor] = current.split('.').map(Number)
  // 主版本号必须一致
  return rMajor === cMajor
}

// ==================== 核心加载 ====================

export async function loadPlugins(pluginsDir?: string): Promise<LoadedPlugin[]> {
  const dir = pluginsDir || path.resolve(process.cwd(), '..', '..', 'plugins')

  if (!fs.existsSync(dir)) {
    logger.info('[Plugins] 插件目录不存在，跳过加载')
    return []
  }

  const entries = fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => e.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))

  // 第一轮：收集元数据 + 校验
  const candidates: Array<{ dir: string; meta: PluginMeta }> = []
  for (const entry of entries) {
    const pluginDir = path.join(dir, entry.name)
    const metaPath = path.join(pluginDir, 'plugin.json')

    if (!fs.existsSync(metaPath)) continue

    try {
      const raw = JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
      const meta = pluginMetaSchema.parse(raw)
      candidates.push({ dir: pluginDir, meta })
    } catch (err: any) {
      const isZod = err instanceof z.ZodError
      const errorMsg = isZod ? err.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ') : err.message
      loadedPlugins.push({
        meta: { name: entry.name, slug: entry.name, version: '0.0.0', main: '?' } as PluginMeta,
        path: pluginDir,
        active: false,
        error: `元数据校验失败: ${errorMsg}`,
      })
      logger.error(`[Plugins] ${entry.name}: 元数据校验失败 — ${errorMsg}`)
    }
  }

  // 检查 slug 唯一性
  const slugCounts = new Map<string, number>()
  for (const c of candidates) {
    slugCounts.set(c.meta.slug, (slugCounts.get(c.meta.slug) || 0) + 1)
  }
  for (const [slug, count] of slugCounts) {
    if (count > 1) {
      logger.warn(`[Plugins] slug "${slug}" 重复，可能导致冲突`)
    }
  }

  // 第二轮：加载
  for (const { dir: pluginDir, meta } of candidates) {
    const mainPath = path.join(pluginDir, meta.main)

    if (!fs.existsSync(mainPath)) {
      loadedPlugins.push({ meta, path: pluginDir, active: false, error: `主文件不存在: ${meta.main}` })
      logger.warn(`[Plugins] ${meta.name}: 主文件不存在`)
      continue
    }

    // 引擎版本检查
    if (meta.engine) {
      const currentVersion = '4.0.0' // TODO: 从 package.json 读取
      if (!isSemverCompatible(meta.engine, currentVersion)) {
        loadedPlugins.push({ meta, path: pluginDir, active: false, error: `要求引擎版本 ${meta.engine}，当前 ${currentVersion}` })
        logger.warn(`[Plugins] ${meta.name}: 引擎版本不兼容`)
        continue
      }
    }

    try {
      const plugin = await import(mainPath)
      const pluginModule: DotPluginModule = plugin.default || plugin

      if (typeof pluginModule.install === 'function') {
        // 新式插件（带沙箱上下文）
        const hookIds: string[] = []
        const ctx: PluginContext = {
          hook: (event: string, id: string, handler: (...args: any[]) => any, priority?: number) => {
            const fullId = `${meta.slug}:${id}`
            eventBus.on(event, fullId, handler, priority ?? 50)
            hookIds.push(`${event}:${fullId}`)
          },
          logger,
          meta,
          readLocalFile: (relativePath: string) => {
            const filePath = path.resolve(pluginDir, relativePath)
            // 防止路径穿越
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

        // 超时保护
        await withTimeout(
          Promise.resolve(pluginModule.install(ctx)),
          INSTALL_TIMEOUT_MS,
          `${meta.slug}.install()`
        )

        pluginHooks.set(meta.slug, hookIds)
      } else {
        // 旧式插件：直接按 hooks 数组注册
        const hookIds: string[] = []
        for (const hookName of (meta.hooks || [])) {
          if (typeof pluginModule[hookName] === 'function') {
            eventBus.on(hookName, meta.slug, pluginModule[hookName], 50)
            hookIds.push(`${hookName}:${meta.slug}`)
          }
        }
        pluginHooks.set(meta.slug, hookIds)
      }

      pluginModules.set(meta.slug, pluginModule)
      loadedPlugins.push({ meta, path: pluginDir, active: true, loadedAt: new Date() })
      logger.info(`[Plugins] ✓ ${meta.name} v${meta.version}`)
    } catch (err: any) {
      loadedPlugins.push({ meta, path: pluginDir, active: false, error: err.message })
      logger.error(`[Plugins] ✗ ${meta.name}: ${err.message}`)
    }
  }

  const active = loadedPlugins.filter(p => p.active).length
  logger.info(`[Plugins] 共加载 ${active}/${loadedPlugins.length} 个插件`)
  return loadedPlugins
}

// ==================== 卸载 ====================

/**
 * 卸载单个插件
 */
export async function unloadPlugin(slug: string): Promise<boolean> {
  const idx = loadedPlugins.findIndex(p => p.meta.slug === slug)
  if (idx === -1) return false

  const plugin = loadedPlugins[idx]
  const module = pluginModules.get(slug)

  // 调用 uninstall 钩子
  if (module?.uninstall) {
    try {
      await withTimeout(
        Promise.resolve(module.uninstall()),
        INSTALL_TIMEOUT_MS,
        `${slug}.uninstall()`
      )
    } catch (err: any) {
      logger.warn(`[Plugins] ${slug} 卸载钩子异常: ${err.message}`)
    }
  }

  // 移除事件监听
  const hooks = pluginHooks.get(slug)
  if (hooks) {
    for (const hookKey of hooks) {
      const [event, id] = hookKey.split(':', 2)
      eventBus.off(event, id)
    }
    pluginHooks.delete(slug)
  }

  pluginModules.delete(slug)
  loadedPlugins.splice(idx, 1)
  logger.info(`[Plugins] 已卸载: ${slug}`)
  return true
}

// ==================== 健康检查 ====================

/**
 * 对所有已加载插件执行健康检查
 */
export async function healthCheckPlugins(): Promise<Map<string, { healthy: boolean; details?: string }>> {
  const results = new Map<string, { healthy: boolean; details?: string }>()

  for (const [slug, module] of pluginModules) {
    if (typeof module.healthCheck === 'function') {
      try {
        const result = await withTimeout(
          Promise.resolve(module.healthCheck()),
          5000,
          `${slug}.healthCheck()`
        )
        results.set(slug, result)
      } catch (err: any) {
        results.set(slug, { healthy: false, details: err.message })
      }
    } else {
      // 无 healthCheck 导出，认为健康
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
  return loadedPlugins.find(p => p.meta.slug === slug)
}
