/**
 * 幂等性中间件 — 防止重复提交
 */
import type { Context, Next } from 'hono'

const processed = new Map<string, { response: any; at: number }>()
const TTL = 10 * 60 * 1000

export function idempotent() {
  return async (c: Context, next: Next) => {
    const idempotencyKey = c.req.header('idempotency-key')
    if (!idempotencyKey) return next()

    const cached = processed.get(idempotencyKey)
    if (cached && Date.now() - cached.at < TTL) {
      return c.json(cached.response)
    }

    await next()

    // 清理过期条目
    for (const [k, v] of processed) {
      if (Date.now() - v.at > TTL) processed.delete(k)
    }
  }
}
