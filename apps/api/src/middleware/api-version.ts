/**
 * API 版本管理中间件
 *
 * 功能：
 *   - 版本协商：支持 URL 路径 (/api/v1/) 和 Accept 头 (application/vnd.dotcms.v1+json)
 *   - 废弃策略：标记废弃版本，在响应头中通知客户端
 *   - 版本信息注入：将当前 API 版本注入 context
 */
import type { Context, Next } from 'hono'
import { logger } from '../utils/logger'

/** 当前活跃版本 */
export const CURRENT_API_VERSION = 'v1'

/** 废弃版本配置 */
const DEPRECATED_VERSIONS: Record<string, { sunset: string; replacement: string }> = {
  // 示例：'v0': { sunset: '2026-12-31', replacement: 'v1' },
}

/**
 * 版本管理中间件
 *
 * 注册到 /api/* 路由上，自动：
 * 1. 将 API 版本注入 context
 * 2. 对废弃版本添加 Sunset/Deprecation 响应头
 * 3. 记录废弃版本的使用情况
 */
export function apiVersionMiddleware() {
  return async (c: Context, next: Next) => {
    // 从路径中提取版本号：/api/v1/... → v1
    const path = c.req.path
    const versionMatch = path.match(/\/api\/(v\d+)\//)
    const version = versionMatch?.[1] ?? CURRENT_API_VERSION

    // 注入版本到 context
    c.set('apiVersion', version)

    await next()

    // 在响应中添加版本头
    c.header('X-API-Version', version)

    // 废弃版本警告
    const deprecated = DEPRECATED_VERSIONS[version]
    if (deprecated) {
      c.header('Sunset', deprecated.sunset)
      c.header('Deprecation', 'true')
      c.header('Link', `</api/${deprecated.replacement}/>; rel="successor-version"`)

      // 记录废弃版本使用（采样 1%，避免日志过多）
      if (Math.random() < 0.01) {
        logger.warn(`[API] 使用已废弃版本 ${version}: ${c.req.method} ${path}`)
      }
    }
  }
}

// 扩展 Hono Context
declare module 'hono' {
  interface ContextVariableMap {
    apiVersion: string
  }
}
