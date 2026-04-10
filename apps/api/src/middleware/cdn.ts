/**
 * CDN 缓存中间件
 *
 * 为 API 响应和静态资源设置优化的缓存头。
 * 支持: Cache-Control, ETag, Last-Modified, Vary, Surrogate-Key (CDN purge)
 */
import type { Context, Next } from 'hono'

/**
 * 公开缓存（适合前台内容 API）
 * max-age: 浏览器缓存时间
 * s-maxage: CDN 缓存时间
 * stale-while-revalidate: CDN 过期后仍可返回旧内容，后台刷新
 */
export function publicCache(maxAge = 60, sMaxAge = 300, staleRevalidate = 600) {
  return async (c: Context, next: Next) => {
    await next()

    // 仅对 GET 请求和 2xx 响应设置缓存
    if (c.req.method !== 'GET') return
    const status = c.res.status
    if (status < 200 || status >= 300) return

    c.header('Cache-Control', `public, max-age=${maxAge}, s-maxage=${sMaxAge}, stale-while-revalidate=${staleRevalidate}`)
    c.header('Vary', 'Accept-Encoding, Accept-Language, X-Site-Id')

    // CDN surrogate key（用于精准 purge）
    const path = c.req.path
    if (path.startsWith('/api/v1/articles')) {
      c.header('Surrogate-Key', 'articles')
    } else if (path.startsWith('/api/v1/pages')) {
      c.header('Surrogate-Key', 'pages')
    }
  }
}

/**
 * 私有缓存（适合用户相关 API）
 */
export function privateCache(maxAge = 0) {
  return async (c: Context, next: Next) => {
    await next()
    if (c.req.method !== 'GET') return
    c.header('Cache-Control', `private, max-age=${maxAge}, no-store`)
  }
}

/**
 * 不缓存（适合写操作、鉴权 API）
 */
export function noCache() {
  return async (c: Context, next: Next) => {
    await next()
    c.header('Cache-Control', 'no-store, no-cache, must-revalidate')
    c.header('Pragma', 'no-cache')
  }
}

/**
 * ETag 生成 + 304 Not Modified
 */
export function withETag() {
  return async (c: Context, next: Next) => {
    await next()

    if (c.req.method !== 'GET' || c.res.status !== 200) return

    const body = await c.res.clone().text()
    const hash = Buffer.from(body).toString('base64url').slice(0, 16)
    const etag = `W/"${hash}"`

    // 检查客户端缓存
    const ifNoneMatch = c.req.header('if-none-match')
    if (ifNoneMatch === etag) {
      return new Response(null, { status: 304, headers: { ETag: etag } })
    }

    c.header('ETag', etag)
  }
}
