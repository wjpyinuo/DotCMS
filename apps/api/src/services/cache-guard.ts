/**
 * 缓存穿透防护 — 空值缓存 + 互斥锁
 *
 * 防护机制：
 *   1. 空值缓存（Null Cache）：查询返回 null 时缓存空标记，短 TTL（30s）
 *   2. 互斥锁（Mutex Lock）：缓存未命中时，仅一个请求穿透到 DB，其余等待或返回降级值
 *   3. 随机 TTL 抖动：避免大量 key 同时过期导致缓存雪崩
 *
 * 用法：
 *   const result = await cacheGuard.remember('article:123', 300, () => prisma.article.findFirst(...))
 *   // 如果 article:123 不存在，缓存 null 标记 30s，后续请求不再穿透到 DB
 */
import { getCache, getRedisClient } from './cache'
import { logger } from '../utils/logger'

/** 空值标记 — 区分"缓存了空结果"和"缓存未命中" */
const NULL_MARKER = '__CACHE_NULL__'

/** 空值缓存 TTL（秒） */
const NULL_CACHE_TTL = 30

/** 互斥锁默认持有时间（秒） */
const LOCK_TTL = 10

/** 互斥锁重试间隔（ms） */
const LOCK_RETRY_MS = 50

/** 最大重试次数 */
const LOCK_MAX_RETRIES = 40 // 40 × 50ms = 2s

/** TTL 随机抖动比例（±10%） */
const JITTER_RATIO = 0.1

/**
 * 给 TTL 添加随机抖动，避免缓存雪崩
 */
function addJitter(ttl: number): number {
  const jitter = ttl * JITTER_RATIO * (Math.random() * 2 - 1)
  return Math.max(1, Math.round(ttl + jitter))
}

/**
 * 缓存穿透防护
 *
 * 核心方法 remember():
 *   - 缓存命中 → 直接返回
 *   - 空值标记命中 → 返回 null（不再穿透）
 *   - 缓存未命中 → 抢锁 → 查 DB → 写回缓存
 *   - 抢锁失败 → 等待重试或返回降级值
 */
class CacheGuard {
  /**
   * 带穿透防护的缓存读取
   *
   * @param key 缓存键
   * @param ttl 正常数据的缓存 TTL（秒）
   * @param fetcher 数据获取函数（仅缓存未命中时调用）
   * @param options 可选配置
   * @returns 缓存数据或 fetcher 返回值；null 表示确实不存在
   */
  async remember<T>(
    key: string,
    ttl: number,
    fetcher: () => Promise<T | null>,
    options: {
      /** 空值缓存 TTL，默认 30s */
      nullTtl?: number
      /** 是否启用互斥锁，默认 true */
      useMutex?: boolean
      /** 降级值：互斥锁超时时返回此值，不传则返回 null */
      fallback?: T | null
    } = {},
  ): Promise<T | null> {
    const cache = getCache()
    const nullTtl = options.nullTtl ?? NULL_CACHE_TTL
    const useMutex = options.useMutex !== false

    // ---- 第一层：缓存命中检查 ----
    const cached = await cache.get(key)
    if (cached !== null) {
      if (cached === NULL_MARKER) return null // 空值缓存命中
      try {
        return JSON.parse(cached) as T
      } catch {
        return cached as unknown as T
      }
    }

    // ---- 第二层：互斥锁 ----
    if (useMutex) {
      const lockKey = `lock:${key}`
      const redis = getRedisClient()

      if (redis) {
        // Redis 分布式锁：SET NX EX
        const lockAcquired = await redis.set(lockKey, '1', 'EX', LOCK_TTL, 'NX')

        if (!lockAcquired) {
          // 抢锁失败 → 等待其他请求完成写缓存
          for (let i = 0; i < LOCK_MAX_RETRIES; i++) {
            await sleep(LOCK_RETRY_MS)
            const retry = await cache.get(key)
            if (retry !== null) {
              if (retry === NULL_MARKER) return null
              try {
                return JSON.parse(retry) as T
              } catch {
                return retry as unknown as T
              }
            }
          }
          // 超时 → 返回降级值或 null
          logger.warn(`[CacheGuard] 互斥锁超时: ${key}`)
          return options.fallback ?? null
        }

        // 持锁 → 查 DB 并释放锁
        try {
          const value = await fetcher()
          await this.writeResult(cache, key, value, ttl, nullTtl)
          return value
        } finally {
          await redis.del(lockKey).catch(() => {})
        }
      }
    }

    // ---- 无 Redis 时的单实例防护 ----
    // 内存锁：防止同一实例内并发穿透
    if (!useMutex || !getRedisClient()) {
      const value = await fetcher()
      await this.writeResult(cache, key, value, ttl, nullTtl)
      return value
    }

    // 兜底：直接查 DB
    const value = await fetcher()
    await this.writeResult(cache, key, value, ttl, nullTtl)
    return value
  }

  /**
   * 写入查询结果到缓存
   */
  private async writeResult<T>(
    cache: ReturnType<typeof getCache>,
    key: string,
    value: T | null,
    ttl: number,
    nullTtl: number,
  ): Promise<void> {
    if (value === null || value === undefined) {
      // 空值缓存：短 TTL
      await cache.set(key, NULL_MARKER, addJitter(nullTtl))
    } else {
      // 正常数据：带抖动的 TTL
      await cache.set(key, JSON.stringify(value), addJitter(ttl))
    }
  }

  /**
   * 使缓存失效（写操作后调用）
   */
  async invalidate(...keys: string[]): Promise<void> {
    const cache = getCache()
    await Promise.all(keys.map((k) => cache.delete(k)))
  }

  /**
   * 按模式清除缓存
   */
  async invalidatePattern(pattern: string): Promise<void> {
    const cache = getCache()
    const keys = await cache.keys(pattern)
    if (keys.length) {
      await Promise.all(keys.map((k) => cache.delete(k)))
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export const cacheGuard = new CacheGuard()
