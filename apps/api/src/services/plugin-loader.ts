/**
 * 插件加载器 — 动态发现并注册插件
 *
 * 扫描 plugins/ 目录，读取 plugin.json 元数据，
 * 导入插件主文件并通过 eventBus 注册钩子。
 */
import fs from 'node:fs'
import path from 'node:path'
import { logger } from '../utils/logger'
import { eventBus } from './events'

interface PluginMeta {
  name: string
  slug: string
  version: string
  main: string
  hooks?: string[]
  description?: string
}

interface LoadedPlugin {
  meta: PluginMeta
  path: string
  active: boolean
  error?: string
}

const loadedPlugins: LoadedPlugin[] = []

/**
 * 加载所有插件
 * @param pluginsDir 插件目录（相对于项目根目录）
 */
export async function loadPlugins(pluginsDir?: string): Promise<LoadedPlugin[]> {
  const dir = pluginsDir || path.resolve(process.cwd(), '..', '..', 'plugins')

  if (!fs.existsSync(dir)) {
    logger.info('[Plugins] 插件目录不存在，跳过加载')
    return []
  }

  const entries = fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => e.isDirectory())

  for (const entry of entries) {
    const pluginDir = path.join(dir, entry.name)
    const metaPath = path.join(pluginDir, 'plugin.json')

    if (!fs.existsSync(metaPath)) continue

    try {
      const meta: PluginMeta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
      const mainPath = path.join(pluginDir, meta.main || 'index.ts')

      if (!fs.existsSync(mainPath)) {
        loadedPlugins.push({ meta, path: pluginDir, active: false, error: `主文件不存在: ${meta.main}` })
        logger.warn(`[Plugins] ${meta.name}: 主文件不存在`)
        continue
      }

      // 动态导入插件
      const plugin = await import(mainPath)
      const pluginModule = plugin.default || plugin

      if (typeof pluginModule.install === 'function') {
        // 新式插件：导出 install({ hook, logger }) 方法
        const hookFn = (event: string, id: string, handler: any, priority?: number) => {
          eventBus.on(event, `${meta.slug}:${id}`, handler, priority ?? 50)
        }
        await pluginModule.install({
          hook: hookFn,
          logger: logger,
          meta,
        })
      } else {
        // 旧式插件：直接按 hooks 数组注册
        for (const hookName of (meta.hooks || [])) {
          if (typeof pluginModule[hookName] === 'function') {
            eventBus.on(hookName, meta.slug, pluginModule[hookName], 50)
          }
        }
      }

      loadedPlugins.push({ meta, path: pluginDir, active: true })
      logger.info(`[Plugins] 已加载: ${meta.name} v${meta.version}`)
    } catch (err: any) {
      loadedPlugins.push({
        meta: { name: entry.name, slug: entry.name, version: '?', main: '?' },
        path: pluginDir,
        active: false,
        error: err.message,
      })
      logger.error(`[Plugins] 加载失败: ${entry.name}`, err)
    }
  }

  logger.info(`[Plugins] 共加载 ${loadedPlugins.filter(p => p.active).length}/${loadedPlugins.length} 个插件`)
  return loadedPlugins
}

/**
 * 获取已加载插件列表
 */
export function getLoadedPlugins(): LoadedPlugin[] {
  return loadedPlugins
}

/**
 * 按 slug 获取插件状态
 */
export function getPlugin(slug: string): LoadedPlugin | undefined {
  return loadedPlugins.find(p => p.meta.slug === slug)
}
