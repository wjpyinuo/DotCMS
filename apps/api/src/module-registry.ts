/**
 * 模块自动注册器
 *
 * 扫描 routes/ 目录（含子目录），自动发现并注册路由模块。
 * 每个路由文件可导出 `register(app: Hono)` 函数，
 * 未导出则按默认约定：导出变量名以 `Routes` 结尾的 Hono 实例自动挂载。
 *
 * 使用方式：
 *   - AUTO_REGISTER=1 启用自动注册（与显式 route-registry 互补）
 *   - 默认：仅用于验证显式注册是否遗漏模块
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
  /** 需要跳过的模块名（不含扩展名） */
  skip?: string[]
}

/**
 * 递归扫描路由文件（含子目录）
 */
function scanRouteFiles(dir: string, baseDir: string = dir): Array<{ file: string; relPath: string }> {
  const results: Array<{ file: string; relPath: string }> = []

  if (!fs.existsSync(dir)) return results

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)

    if (entry.isDirectory()) {
      // 递归扫描子目录（auth/, content/, commerce/, system/, member/）
      results.push(...scanRouteFiles(fullPath, baseDir))
    } else if (
      (entry.name.endsWith('.ts') || entry.name.endsWith('.js')) &&
      !entry.name.startsWith('_') &&
      !entry.name.endsWith('.test.ts') &&
      !entry.name.endsWith('.spec.ts')
    ) {
      const relPath = path.relative(baseDir, fullPath)
      results.push({ file: fullPath, relPath })
    }
  }

  return results
}

/**
 * 从路由文件推导挂载路径
 *
 * 推导规则（与 route-registry.ts 显式注册保持一致）：
 *   content/article.ts + articleRoutes → /article
 *   system/navigation.ts + navigationRoutes → /navigation
 *   auth/oauth.ts + oauthRoutes → /oauth
 *
 * 子目录仅用于组织文件，不参与路径拼接。
 */
function deriveMountPath(prefix: string, exportKey: string): string {
  // articleRoutes → article, customModelRoutes → custom-model
  const routeName = exportKey
    .replace(/Routes$/, '')
    .replace(/([A-Z])/g, '-$1')
    .toLowerCase()
    .replace(/^-/, '')
  return `${prefix}/${routeName}`
}

/**
 * 自动扫描并注册路由模块（支持子目录）
 */
export async function registerModules(app: Hono, config: ModuleConfig): Promise<void> {
  const { routesDir, prefix, skip = [] } = config

  if (!fs.existsSync(routesDir)) {
    logger.warn(`[ModuleRegistry] 路由目录不存在: ${routesDir}`)
    return
  }

  const files = scanRouteFiles(routesDir)
    .filter(f => {
      const baseName = path.basename(f.file).replace(/\.(ts|js)$/, '')
      return !skip.includes(baseName)
    })
    .sort((a, b) => a.relPath.localeCompare(b.relPath))

  let registered = 0

  for (const { file, relPath } of files) {
    const moduleName = relPath.replace(/\.(ts|js)$/, '').replace(/\\/g, '/')

    try {
      const mod: RouteModule = await import(file)

      // 方式 1: 导出 register 函数（推荐）
      if (typeof mod.register === 'function') {
        mod.register(app)
        logger.info(`[ModuleRegistry] ✓ ${moduleName} (register)`)
        registered++
        continue
      }

      // 方式 2: 导出 *Routes Hono 实例（兼容旧代码）
      const routeExport = Object.entries(mod).find(
        ([key, val]) => key.endsWith('Routes') && val instanceof Hono
      )
      if (routeExport) {
        const [key, router] = routeExport
        const mountPath = deriveMountPath(prefix, key)
        app.route(mountPath, router as Hono)
        logger.info(`[ModuleRegistry] ✓ ${moduleName} → ${mountPath}`)
        registered++
        continue
      }

      logger.warn(`[ModuleRegistry] ⚠ ${moduleName}: 无 register() 或 *Routes 导出，跳过`)
    } catch (err: unknown) {
      logger.error(`[ModuleRegistry] ✗ ${moduleName}: ${(err as Error).message}`)
    }
  }

  logger.info(`[ModuleRegistry] 自动注册完成: ${registered}/${files.length} 个模块`)
}

/**
 * 发现所有路由模块（不注册，仅用于验证）
 * 返回发现的模块导出名列表，用于与显式注册对比
 */
export function discoverRouteModules(routesDir: string): Array<{ file: string; exportName: string }> {
  if (!fs.existsSync(routesDir)) return []

  const results: Array<{ file: string; exportName: string }> = []

  for (const { file, relPath } of scanRouteFiles(routesDir)) {
    // 读取文件内容查找 *Routes 导出
    try {
      const content = fs.readFileSync(file, 'utf-8')
      // 匹配 export const/function xxxRoutes 和 export { xxxRoutes, ... }
      const routesNames = new Set<string>()
      for (const m of content.matchAll(/export\s+(?:const|function)\s+(\w+Routes)\b/g)) {
        routesNames.add(m[1])
      }
      for (const m of content.matchAll(/export\s*\{([^}]+)\}/g)) {
        for (const name of m[1].matchAll(/(\w+Routes)/g)) {
          routesNames.add(name[1])
        }
      }
      for (const exportName of routesNames) {
        results.push({
          file: relPath.replace(/\.(ts|js)$/, '').replace(/\\/g, '/'),
          exportName,
        })
      }
    } catch { /* 跳过读取失败的文件 */ }
  }

  return results.sort((a, b) => a.file.localeCompare(b.file))
}
