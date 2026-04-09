/**
 * 滑动窗口限流中间件
 *
 * 生产环境自动使用 Redis（支持多实例），无 Redis 时降级到内存 Map。
 * 内存模式仅适用于单实例部署。
 */
import type { Context, Next } from 'hono'
import { AppError } from '../utils/errors'
import { logger } from '../utils/logger'

interface RateLimitOptions {
  windowMs: number
  max: number
  keyGenerator?: (c: Context) => string
  prefix?: string
}

// ---- 内存存储（降级方案） ----

interface MemoryEntry {
  count: number
  resetAt: number
}

const memoryStore = new Map<string, MemoryEntry>()

// 定期清理过期条目
const cleanupTimer = setInterval(() => {
  const now = Date.now()
  for (const [key, val] of memoryStore) {
    if (now > val.resetAt) memoryStore.delete(key)
  }
}, 60_000)
cleanupTimer.unref() // 不阻止进程退出

// ESM: 使用动态 import 替代 require
async function getRedis(): Promise<any | null> {
  try {
    const cacheModule = await import('../services/cache')
    const redis = cacheModule.getRedisClient?.()
    if (redis && redis.status === 'ready') return redis
  } catch { /* Redis 未初始化或不可用 */ }
  return null
}

// ---- 通用 Key 生成 ----

function defaultKeyGenerator(c: Context): string {
  return c.req.header('x-forwarded-for')
    || c.req.header('x-real-ip')
    || c.req.header('cf-connecting-ip')
    || 'unknown'
}

// ---- 主函数 ----

export function rateLimiter(opts: RateLimitOptions = { windowMs: 15 * 60 * 1000, max: 200 }) {
  const prefix = opts.prefix || 'rl'
  const keyGen = opts.keyGenerator || defaultKeyGenerator
  const windowSec = Math.ceil(opts.windowMs / 1000)

  return async (c: Context, next: Next) => {
    const key = keyGen(c)
    const redisKey = `${prefix}:${key}`

    const redis = await getRedis()

    if (redis) {
      // Redis 模式 — 滑动窗口
      try {
        const count = await redis.incr(redisKey)
        if (count === 1) {
          await redis.expire(redisKey, windowSec)
        }
        const ttl = await redis.ttl(redisKey)
        const remaining = Math.max(0, opts.max - count)

        c.header('X-RateLimit-Limit', String(opts.max))
        c.header('X-RateLimit-Remaining', String(remaining))

        if (count > opts.max) {
          c.header('Retry-After', String(ttl > 0 ? ttl : windowSec))
          throw AppError.tooManyRequests()
        }

        return next()
      } catch (err) {
        if (err instanceof AppError) throw err
        logger.warn('[RateLimit] Redis 错误，降级到内存模式:', err)
        // Redis 故障时继续走内存逻辑
      }
    }

    // 内存模式
    const now = Date.now()
    const entry = memoryStore.get(redisKey)

    if (!entry || now > entry.resetAt) {
      memoryStore.set(redisKey, { count: 1, resetAt: now + opts.windowMs })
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
 * 严格限流 — 登录/注册/安装等敏感接口
 * 15 分钟内最多 15 次请求
 */
export function strictRateLimiter() {
  return rateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 15,
    prefix: 'strict',
  })
}
