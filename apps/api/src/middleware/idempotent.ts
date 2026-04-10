/**
 * 幂等性中间件 — 防止重复提交
 *
 * 通过 Idempotency-Key 请求头识别重复请求，
 * 缓存响应结果（限制大小），在 TTL 内返回相同响应。
 */
import type { Context, Next, ContentfulStatusCode } from 'hono'

interface CachedResponse {
  status: number
  body: string       // 序列化的 JSON 字符串
  at: number
}

const processed = new Map<string, CachedResponse>()
const TTL = 10 * 60 * 1000       // 10 分钟
const MAX_BODY_SIZE = 64 * 1024   // 64KB — 超过则不缓存
const MAX_ENTRIES = 1000          // 最大缓存条目数

// 定时清理（不随请求量增长）
const cleanupTimer = setInterval(() => {
  const now = Date.now()
  for (const [key, val] of processed) {
    if (now - val.at > TTL) processed.delete(key)
  }
}, 60_000)
cleanupTimer.unref()

export function idempotent() {
  return async (c: Context, next: Next) => {
    const idempotencyKey = c.req.header('idempotency-key')
    if (!idempotencyKey) return next()

    // 返回缓存的响应
    const cached = processed.get(idempotencyKey)
    if (cached && Date.now() - cached.at < TTL) {
      return c.json(JSON.parse(cached.body), cached.status as ContentfulStatusCode)
    }

    await next()

    // 捕获并缓存响应（仅对成功的 POST/PUT/PATCH 缓存）
    if (['POST', 'PUT', 'PATCH'].includes(c.req.method)) {
      try {
        const body = await c.res.clone().text()
        if (body.length <= MAX_BODY_SIZE) {
          // 超过最大条目数时清理最旧的
          if (processed.size >= MAX_ENTRIES) {
            const oldest = [...processed.entries()].sort((a, b) => a[1].at - b[1].at)[0]
            if (oldest) processed.delete(oldest[0])
          }
          processed.set(idempotencyKey, {
            status: c.res.status,
            body,
            at: Date.now(),
          })
        }
        // 超过 MAX_BODY_SIZE 的响应不缓存，避免内存爆炸
      } catch { /* 忽略 */ }
    }
  }
}
