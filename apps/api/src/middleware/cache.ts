/**
 * HTTP 缓存中间件 — ETag + Cache-Control
 */
import type { Context, Next } from 'hono'
import crypto from 'node:crypto'

export function httpCache(maxAge = 3600) {
  return async (c: Context, next: Next) => {
    // 仅缓存 GET 请求
    if (c.req.method !== 'GET') return next()

    await next()

    const body = await c.res.clone().text().catch(() => '')
    if (body) {
      const etag = '"' + crypto.createHash('md5').update(body).digest('hex') + '"'
      const ifNoneMatch = c.req.header('if-none-match')

      if (ifNoneMatch === etag) {
        return c.body(null, 304)
      }

      c.header('ETag', etag)
      c.header('Cache-Control', `public, max-age=${maxAge}`)
    }
  }
}
