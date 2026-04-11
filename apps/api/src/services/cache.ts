/**
 * 缓存抽象层 — Redis / 内存自动降级
 *
 * 内存缓存特性：
 *   - LRU 淘汰：超过 MAX_ENTRIES 时淘汰最久未访问的条目
 *   - TTL 过期：惰性删除 + 定期清理
 *   - 定量清理：避免单次清理阻塞过久
 */
import { AppError } from '../../utils/errors'
import { logger } from '../utils/logger'

interface CacheDriver {
  get(key: string): Promise<string | null>
  set(key: string, value: string, ttl?: number): Promise<void>
  delete(key: string): Promise<void>
  keys(pattern: string): Promise<string[]>
  remember<T>(key: string, ttl: number, fetcher: () => Promise<T>): Promise<T>
  flush(): Promise<void>
  close(): Promise<void>
  readonly driverType: string
}

// ==================== 内存缓存（LRU + 容量限制） ====================

const MEMORY_CACHE_MAX = 10_000
const CLEANUP_BATCH = 500 // 每次清理最多处理的条目数

class MemoryCache implements CacheDriver {
  driverType = 'memory'

  // 使用 Map 的插入顺序特性实现 LRU（每次 get 时 delete + re-set 移到末尾）
  private store = new Map<string, { value: string; expires: number }>()

  private cleanupTimer: ReturnType<typeof setInterval>

  constructor() {
    // 定期清理过期条目（每 30 秒）
    this.cleanupTimer = setInterval(() => this.cleanupExpired(), 30_000)
    this.cleanupTimer.unref()
  }

  /** 惰性获取：过期则删除并返回 null */
  async get(key: string) {
    const entry = this.store.get(key)
    if (!entry) return null
    if (entry.expires > 0 && Date.now() > entry.expires) {
      this.store.delete(key)
      return null
    }
    // LRU: 移到末尾（最近使用）
    this.store.delete(key)
    this.store.set(key, entry)
    return entry.value
  }

  async set(key: string, value: string, ttl?: number) {
    // 如果已存在，先删除（更新位置）
    this.store.delete(key)

    // 超出容量 → 淘汰最久未使用的（Map 头部）
    if (this.store.size >= MEMORY_CACHE_MAX) {
      const oldestKey = this.store.keys().next().value!
      this.store.delete(oldestKey)
    }

    this.store.set(key, { value, expires: ttl ? Date.now() + ttl * 1000 : 0 })
  }

  async delete(key: string) {
    this.store.delete(key)
  }

  async keys(pattern: string) {
    const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$')
    return [...this.store.keys()].filter((k) => regex.test(k))
  }

  async remember<T>(key: string, ttl: number, fetcher: () => Promise<T>): Promise<T> {
    const cached = await this.get(key)
    if (cached) return JSON.parse(cached) as T
    const value = await fetcher()
    await this.set(key, JSON.stringify(value), ttl)
    return value
  }

  async flush() {
    this.store.clear()
  }

  async close() {
    clearInterval(this.cleanupTimer)
    this.store.clear()
  }

  /** 定期清理过期条目（分批，避免阻塞） */
  private cleanupExpired() {
    const now = Date.now()
    let cleaned = 0
    for (const [key, entry] of this.store) {
      if (cleaned >= CLEANUP_BATCH) break
      if (entry.expires > 0 && now > entry.expires) {
        this.store.delete(key)
        cleaned++
      }
    }
    if (cleaned > 0) {
      logger.debug(`[Cache:Memory] 清理 ${cleaned} 个过期条目，当前 ${this.store.size} 条`)
    }
  }
}

// ==================== Redis 类型定义 ====================

/** 最小 Redis 客户端接口（覆盖实际使用的方法） */
export interface RedisClient {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<'OK'>
  setex(key: string, seconds: number, value: string): Promise<'OK'>
  del(...keys: string[]): Promise<number>
  keys(pattern: string): Promise<string[]>
  exists(key: string): Promise<number>
  incr(key: string): Promise<number>
  expire(key: string, seconds: number): Promise<number>
  ttl(key: string): Promise<number>
  ping(): Promise<string>
  quit(): Promise<'OK'>
  status: string
}

// ==================== Redis 缓存 ====================

class RedisCache implements CacheDriver {
  driverType = 'redis'
  private redis: RedisClient

  constructor(redis: RedisClient) {
    this.redis = redis
  }

  async get(key: string) {
    return this.redis.get(`dotcms:${key}`)
  }

  async set(key: string, value: string, ttl?: number) {
    if (ttl) await this.redis.setex(`dotcms:${key}`, ttl, value)
    else await this.redis.set(`dotcms:${key}`, value)
  }

  async delete(key: string) {
    await this.redis.del(`dotcms:${key}`)
  }

  async keys(pattern: string) {
    const keys = await this.redis.keys(`dotcms:${pattern}`)
    return keys.map((k: string) => k.replace('dotcms:', ''))
  }

  async remember<T>(key: string, ttl: number, fetcher: () => Promise<T>): Promise<T> {
    const cached = await this.get(key)
    if (cached) return JSON.parse(cached) as T
    const value = await fetcher()
    await this.set(key, JSON.stringify(value), ttl)
    return value
  }

  async flush() {
    const keys = await this.redis.keys('dotcms:*')
    if (keys.length) await this.redis.del(...keys)
  }

  async close() {
    await this.redis.quit()
  }
}

// ==================== 初始化 ====================

let redisClient: RedisClient | null = null
let cacheInstance: CacheDriver | null = null

export async function initCache(): Promise<CacheDriver> {
  if (cacheInstance) return cacheInstance

  const redisUrl = process.env.REDIS_URL
  const sentinelHosts = process.env.REDIS_SENTINEL_HOSTS // e.g. "sentinel-1:26379,sentinel-2:26379,sentinel-3:26379"
  const sentinelName = process.env.REDIS_SENTINEL_NAME || 'dotcms-redis'

  try {
    const { default: Redis } = await import('ioredis')
    let redis: InstanceType<typeof Redis>

    if (sentinelHosts) {
      // Sentinel 模式：自动发现 master + 故障转移
      const sentinels = sentinelHosts.split(',').map((h) => {
        const [host, port] = h.trim().split(':')
        return { host, port: Number(port) || 26379 }
      })
      redis = new Redis({
        sentinels,
        name: sentinelName,
        sentinelPassword: process.env.REDIS_PASSWORD,
        password: process.env.REDIS_PASSWORD,
        maxRetriesPerRequest: 3,
        enableReadyCheck: true,
        retryStrategy: (times: number) => Math.min(times * 200, 5000),
        sentinelRetryStrategy: (times: number) => Math.min(times * 200, 5000),
        lazyConnect: false,
      })
      logger.info(`[Cache] Redis Sentinel 模式 → ${sentinels.length} sentinel(s), master: ${sentinelName}`)
    } else if (redisUrl) {
      // 直连模式（向后兼容）
      redis = new Redis(redisUrl, {
        maxRetriesPerRequest: 3,
        enableReadyCheck: true,
        retryStrategy: (times: number) => Math.min(times * 200, 5000),
      })
      logger.info('[Cache] Redis 直连模式')
    } else {
      cacheInstance = new MemoryCache()
      logger.info('[Cache] 使用内存缓存（生产环境建议配置 Redis）')
      return cacheInstance
    }

    await redis.ping()
    redisClient = redis as unknown as RedisClient
    cacheInstance = new RedisCache(redis as unknown as RedisClient)
    logger.info('[Cache] Redis 已连接')
  } catch (err) {
    logger.warn({ err }, '[Cache] Redis 连接失败，降级到内存缓存')
    cacheInstance = new MemoryCache()
  }
  return cacheInstance
}

export function getCache(): CacheDriver {
  if (!cacheInstance) throw AppError.internal('缓存未初始化')
  return cacheInstance
}

export function getRedisClient(): RedisClient | null {
  return redisClient
}
