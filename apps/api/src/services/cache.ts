/**
 * 缓存抽象层 — Redis / 内存自动降级
 */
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

class MemoryCache implements CacheDriver {
  driverType = 'memory'
  private store = new Map<string, { value: string; expires: number }>()

  async get(key: string) {
    const entry = this.store.get(key)
    if (!entry) return null
    if (entry.expires > 0 && Date.now() > entry.expires) { this.store.delete(key); return null }
    return entry.value
  }
  async set(key: string, value: string, ttl?: number) {
    this.store.set(key, { value, expires: ttl ? Date.now() + ttl * 1000 : 0 })
  }
  async delete(key: string) { this.store.delete(key) }
  async keys(pattern: string) {
    const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$')
    return [...this.store.keys()].filter(k => regex.test(k))
  }
  async remember<T>(key: string, ttl: number, fetcher: () => Promise<T>): Promise<T> {
    const cached = await this.get(key)
    if (cached) return JSON.parse(cached) as T
    const value = await fetcher()
    await this.set(key, JSON.stringify(value), ttl)
    return value
  }
  async flush() { this.store.clear() }
  async close() { this.store.clear() }
}

class RedisCache implements CacheDriver {
  driverType = 'redis'
  private redis: any

  constructor(redis: any) { this.redis = redis }

  async get(key: string) { return this.redis.get(`dotcms:${key}`) }
  async set(key: string, value: string, ttl?: number) {
    if (ttl) await this.redis.setex(`dotcms:${key}`, ttl, value)
    else await this.redis.set(`dotcms:${key}`, value)
  }
  async delete(key: string) { await this.redis.del(`dotcms:${key}`) }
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
  async close() { await this.redis.quit() }
}

let redisClient: any = null

let cacheInstance: CacheDriver | null = null

export async function initCache(): Promise<CacheDriver> {
  if (cacheInstance) return cacheInstance

  const redisUrl = process.env.REDIS_URL
  if (redisUrl) {
    try {
      const { default: Redis } = await import('ioredis')
      const redis = new Redis(redisUrl, { maxRetriesPerRequest: 3 })
      await redis.ping()
      redisClient = redis
      cacheInstance = new RedisCache(redis)
      logger.info('[Cache] Redis 驱动已连接')
    } catch (err) {
      logger.warn('[Cache] Redis 连接失败，降级到内存缓存')
      cacheInstance = new MemoryCache()
    }
  } else {
    cacheInstance = new MemoryCache()
    logger.info('[Cache] 使用内存缓存（生产环境建议配置 Redis）')
  }
  return cacheInstance
}

export function getCache(): CacheDriver {
  if (!cacheInstance) throw new Error('缓存未初始化，请先调用 initCache()')
  return cacheInstance
}

/**
 * 获取原始 Redis 客户端实例（仅当 Redis 可用时返回，否则 null）
 */
export function getRedisClient(): any | null {
  return redisClient
}
