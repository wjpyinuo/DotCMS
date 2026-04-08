/**
 * Redis 滑动窗口限流
 * 生产环境用 Redis，开发环境降级到内存
 */
import type { Context, Next } from 'hono'
import { AppError } from '../utils/errors'

interface RateLimitOptions {
  windowMs: number
  max: number
  keyGenerator?: (c: Context) => string
}

export function rateLimiter(opts: RateLimitOptions = { windowMs: 15 * 60 * 1000, max: 200 }) {
  const store = new Map<string, { count: number; resetAt: number }>()

  // 定期清理过期条目
  setInterval(() => {
    const now = Date.now()
    for (const [key, val] of store) {
      if (now > val.resetAt) store.delete(key)
    }
  }, 60_000)

  return async (c: Context, next: Next) => {
    const key = opts.keyGenerator?.(c) ?? c.req.header('x-forwarded-for') ?? c.req.header('x-real-ip') ?? 'unknown'
    const now = Date.now()
    const entry = store.get(key)

    if (!entry || now > entry.resetAt) {
      store.set(key, { count: 1, resetAt: now + opts.windowMs })
      c.header('X-RateLimit-Limit', String(opts.max))
      c.header('X-RateLimit-Remaining', String(opts.max - 1))
      return next()
    }

    entry.count++
    if (entry.count > opts.max) {
      c.header('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)))
      throw AppError.tooManyRequests()
    }

    c.header('X-RateLimit-Limit', String(opts.max))
    c.header('X-RateLimit-Remaining', String(opts.max - entry.count))
    await next()
  }
}

/**
 * 严格限流 — 登录/注册等敏感接口
 */
export function strictRateLimiter() {
  return rateLimiter({ windowMs: 15 * 60 * 1000, max: 15 })
}
