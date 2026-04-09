/**
 * HTTP 缓存中间件 — ETag + Cache-Control
 *
 * 安全策略：
 *   - 公开内容（文章、页面、分类等）→ public 缓存
 *   - 用户相关接口（auth、member、dashboard 等）→ 禁止缓存
 *   - 已认证请求 → private 缓存或禁止缓存
 *   - 错误响应（>=400）→ 不缓存
 *   - 仅缓存 GET 请求
 */
import type { Context, Next } from 'hono'
import crypto from 'node:crypto'

// 永不缓存的路径前缀（含用户私密数据）
const NO_CACHE_PREFIXES = [
  '/api/auth',
  '/api/member',
  '/api/dashboard',
  '/api/config',
  '/api/logs',
  '/api/system',
  '/api/inquiries',
  '/api/customer-service',
  '/api/forms',        // 表单提交
  '/api/lottery',      // 抽奖含用户状态
  '/api/oauth',        // OAuth 流程
  '/api/import-export', // 数据导出
]

// 仅公开内容可被 CDN/代理缓存
const PUBLIC_CACHE_PREFIXES = [
  '/api/articles',
  '/api/pages',
  '/api/categories',
  '/api/tags',
  '/api/links',
  '/api/navigations',
  '/api/seo',
  '/api/products',
  '/api/product-attributes',
]

export function httpCache(maxAge = 300) {
  return async (c: Context, next: Next) => {
    // 仅缓存 GET 请求
    if (c.req.method !== 'GET') return next()

    const path = c.req.path

    // 用户相关接口 → 禁止缓存
    if (NO_CACHE_PREFIXES.some(p => path.startsWith(p))) {
      c.header('Cache-Control', 'no-store, no-cache, must-revalidate')
      return next()
    }

    await next()

    // 错误响应不缓存
    if (c.res.status >= 400) {
      c.header('Cache-Control', 'no-store')
      return
    }

    const body = await c.res.clone().text().catch(() => '')
    if (!body) return

    const etag = '"' + crypto.createHash('md5').update(body).digest('hex') + '"'
    const ifNoneMatch = c.req.header('if-none-match')

    if (ifNoneMatch === etag) {
      return c.body(null, 304)
    }

    c.header('ETag', etag)

    // 公开内容 → public 缓存 + stale-while-revalidate
    if (PUBLIC_CACHE_PREFIXES.some(p => path.startsWith(p))) {
      c.header('Cache-Control', `public, max-age=${maxAge}, stale-while-revalidate=60`)
    } else {
      // 其他未明确分类的 API
      const authHeader = c.req.header('authorization')
      if (authHeader) {
        c.header('Cache-Control', 'private, no-cache')
      } else {
        c.header('Cache-Control', `public, max-age=${Math.min(maxAge, 60)}, stale-while-revalidate=30`)
      }
    }
  }
}
