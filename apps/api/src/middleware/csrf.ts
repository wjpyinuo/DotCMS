/**
 * CSRF 防护 — Double Submit Cookie
 */
import type { Context, Next } from 'hono'
import crypto from 'node:crypto'

export function csrfGuard() {
  return async (c: Context, next: Next) => {
    // 跳过 GET/HEAD/OPTIONS
    if (['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) return next()

    const token = c.req.header('x-csrf-token') || c.req.header('x-xsrf-token')
    const cookie = getCookie(c, 'csrf_token')

    if (!token || !cookie || token !== cookie) {
      return c.json({ code: 403, message: 'CSRF 验证失败' }, 403)
    }

    await next()
  }
}

export function csrfTokenEndpoint() {
  return (c: Context) => {
    const token = crypto.randomBytes(32).toString('hex')
    const isProduction = process.env.NODE_ENV === 'production'
    const secureFlag = isProduction ? '; Secure' : ''
    c.header('Set-Cookie', `csrf_token=${token}; Path=/; SameSite=Strict; HttpOnly${secureFlag}`)
    return c.json({ code: 200, data: { token } })
  }
}

function getCookie(c: Context, name: string): string | null {
  const cookies = c.req.header('cookie') || ''
  const match = cookies.match(new RegExp(`${name}=([^;]+)`))
  return match ? match[1] : null
}
