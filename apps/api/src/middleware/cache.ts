/**
 * HTTP 缓存中间件 — ETag + Cache-Control
 *
 * 安全策略：
 *   - 公开内容（文章、页面、分类等）→ public 缓存
 *   - 用户相关接口（auth、member、dashboard 等）→ 禁止缓存
 *   - 已认证请求 → private 缓存或禁止缓存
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
  '/api/inquiries',    // 询价含用户信息
  '/api/messages',
  '/api/customer-service',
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

    const body = await c.res.clone().text().catch(() => '')
    if (!body) return

    const etag = '"' + crypto.createHash('md5').update(body).digest('hex') + '"'
    const ifNoneMatch = c.req.header('if-none-match')

    if (ifNoneMatch === etag) {
      return c.body(null, 304)
    }

    c.header('ETag', etag)

    // 公开内容 → public 缓存
    if (PUBLIC_CACHE_PREFIXES.some(p => path.startsWith(p))) {
      c.header('Cache-Control', `public, max-age=${maxAge}`)
    } else {
      // 其他未明确分类的 API → private + 短缓存
      const authHeader = c.req.header('authorization')
      if (authHeader) {
        c.header('Cache-Control', 'private, max-age=0')
      } else {
        c.header('Cache-Control', `public, max-age=${Math.min(maxAge, 60)}`)
      }
    }
  }
}
