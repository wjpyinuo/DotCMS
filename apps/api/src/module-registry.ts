/**
 * 路由模块验证器
 *
 * 职责：扫描 routes/ 目录，验证显式 route-registry 是否遗漏路由模块。
 * 不执行任何注册操作 — 路由注册统一由 route-registry.ts 负责。
 *
 * 仅在开发模式下运行（NODE_ENV !== 'production'）。
 */
import fs from 'node:fs'
import path from 'node:path'
import { logger } from './utils/logger'

/**
 * 递归扫描路由文件（含子目录）
 */
function scanRouteFiles(dir: string, baseDir: string = dir): Array<{ file: string; relPath: string }> {
  const results: Array<{ file: string; relPath: string }> = []

  if (!fs.existsSync(dir)) return results

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)

    if (entry.isDirectory()) {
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
 * 发现所有路由模块（不注册，仅用于验证）
 * 返回发现的模块导出名列表，用于与显式注册对比
 */
export function discoverRouteModules(routesDir: string): Array<{ file: string; exportName: string }> {
  if (!fs.existsSync(routesDir)) return []

  const results: Array<{ file: string; exportName: string }> = []

  for (const { file, relPath } of scanRouteFiles(routesDir)) {
    try {
      const content = fs.readFileSync(file, 'utf-8')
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
    } catch (err) {
      logger.debug('[ModuleRegistry] 跳过不可读文件:', err)
    }
  }

  return results.sort((a, b) => a.file.localeCompare(b.file))
}

/**
 * 从导出名推导挂载路径（与 route-registry.ts 保持一致）
 */
export function deriveMountPath(exportName: string): string {
  return exportName
    .replace(/Routes$/, '')
    .replace(/([A-Z])/g, '-$1')
    .toLowerCase()
    .replace(/^-/, '')
}
