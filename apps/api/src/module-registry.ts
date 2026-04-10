/**
 * 模块自动注册器
 *
 * 扫描 routes/ 目录，自动发现并注册路由模块。
 * 每个路由文件可导出 `register(app: Hono)` 函数，
 * 未导出则按默认约定：导出变量名以 `Routes` 结尾的 Hono 实例自动挂载。
 */
import { Hono } from 'hono'
import fs from 'node:fs'
import path from 'node:path'
import { logger } from './utils/logger'

interface RouteModule {
  /** 模块注册函数（推荐方式） */
  register?: (app: Hono) => void
  /** 导出的 Hono 实例（兼容旧方式） */
  [key: string]: unknown
}

export interface ModuleConfig {
  /** 路由目录路径 */
  routesDir: string
  /** 路由前缀 */
  prefix: string
  /** 需要跳过的文件名（不含扩展名） */
  skip?: string[]
}

/**
 * 自动扫描并注册路由模块
 */
export async function registerModules(app: Hono, config: ModuleConfig): Promise<void> {
  const { routesDir, prefix, skip = [] } = config

  if (!fs.existsSync(routesDir)) {
    logger.warn(`[ModuleRegistry] 路由目录不存在: ${routesDir}`)
    return
  }

  const files = fs.readdirSync(routesDir)
    .filter(f => f.endsWith('.ts') || f.endsWith('.js'))
    .filter(f => !f.startsWith('_') && !f.endsWith('.test.ts') && !f.endsWith('.spec.ts'))
    .filter(f => !skip.includes(f.replace(/\.(ts|js)$/, '')))
    .sort()

  for (const file of files) {
    const moduleName = file.replace(/\.(ts|js)$/, '')
    const modulePath = path.join(routesDir, file)

    try {
      const mod: RouteModule = await import(modulePath)

      // 方式 1: 导出 register 函数（推荐）
      if (typeof mod.register === 'function') {
        mod.register(app)
        logger.info(`[ModuleRegistry] ✓ ${moduleName} (register)`)
        continue
      }

      // 方式 2: 导出 *Routes Hono 实例（兼容旧代码）
      const routeExport = Object.entries(mod).find(
        ([key, val]) => key.endsWith('Routes') && val instanceof Hono
      )
      if (routeExport) {
        const [key, router] = routeExport
        // 路由名推导：articleRoutes → /article
        const routeName = key.replace(/Routes$/, '').replace(/([A-Z])/g, '-$1').toLowerCase().replace(/^-/, '')
        app.route(`${prefix}/${routeName}`, router as Hono)
        logger.info(`[ModuleRegistry] ✓ ${moduleName} → ${prefix}/${routeName}`)
        continue
      }

      logger.warn(`[ModuleRegistry] ⚠ ${moduleName}: 无 register() 或 *Routes 导出，跳过`)
    } catch (err: unknown) {
      logger.error(`[ModuleRegistry] ✗ ${moduleName}: ${(err as Error).message}`)
    }
  }
}
