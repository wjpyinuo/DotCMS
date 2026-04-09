/**
 * 反作弊中间件 — 针对抽奖等敏感接口
 */
import type { Context, Next } from 'hono'
import { AppError } from '../utils/errors'

const ipRequests = new Map<string, { count: number; resetAt: number }>()

export function antiCheat(windowMs = 60000, maxPerIp = 5) {
  return async (c: Context, next: Next) => {
    const ip = c.req.header('x-forwarded-for') || c.req.header('x-real-ip') || 'unknown'
    const now = Date.now()
    const entry = ipRequests.get(ip)

    if (!entry || now > entry.resetAt) {
      ipRequests.set(ip, { count: 1, resetAt: now + windowMs })
    } else {
      entry.count++
      if (entry.count > maxPerIp) throw AppError.tooManyRequests('操作过于频繁')
    }

    await next()
  }
}
