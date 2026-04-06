/**
 * Qidot CMS — 增强型缓存系统
 * 
 * 支持 Redis / 内存双驱动，自动降级
 * - 生产环境：优先 Redis（支持多实例共享）
 * - 开发环境：内存缓存（零依赖）
 * - 自动故障降级：Redis 断连时自动切到内存
 */

import NodeCache from 'node-cache';
import type { CacheDriver } from '../../types/index';
import { logger } from '../../utils/logger';

// ================================================================
// 内存驱动
// ================================================================

class MemoryCacheDriver implements CacheDriver {
  readonly driverType = 'memory' as const;
  private store: NodeCache;

  constructor(stdTTL = 3600) {
    this.store = new NodeCache({ stdTTL, checkperiod: stdTTL * 0.2, useClones: true });
  }

  async init(): Promise<void> {
    logger.info('[Cache] 内存缓存驱动已初始化');
  }

  async get<T>(key: string): Promise<T | null> {
    const val = this.store.get<T>(key);
    return val ?? null;
  }

  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds) {
      this.store.set(key, value, ttlSeconds);
    } else {
      this.store.set(key, value);
    }
  }

  async delete(key: string): Promise<boolean> {
    return this.store.del(key) > 0;
  }

  async remember<T>(key: string, ttlSeconds: number, fetcher: () => Promise<T>): Promise<T> {
    const cached = this.store.get<T>(key);
    if (cached !== undefined) return cached;

    const value = await fetcher();
    this.store.set(key, value, ttlSeconds);
    return value;
  }

  async keys(pattern: string): Promise<string[]> {
    const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
    return this.store.keys().filter(k => regex.test(k));
  }

  async flush(): Promise<void> {
    this.store.flushAll();
  }

  async close(): Promise<void> {
    this.store.close();
  }
}

// ================================================================
// Redis 驱动
// ================================================================

class RedisCacheDriver implements CacheDriver {
  readonly driverType = 'redis' as const;
  private client: InstanceType<typeof import('ioredis').default> | null = null;
  private prefix: string;

  constructor(private url: string, prefix = 'qidot:') {
    this.prefix = prefix;
  }

  async init(): Promise<void> {
    try {
      const IORedis: any = await import('ioredis');
      const RedisClass = IORedis.default ?? IORedis;
      this.client = new RedisClass(this.url, {
        maxRetriesPerRequest: 3,
        retryStrategy(times: number) {
          if (times > 5) return null;
          return Math.min(times * 200, 2000);
        },
        lazyConnect: true,
      });
      await this.client!.connect();
      await this.client!.ping();
      logger.info(`[Cache] Redis 缓存驱动已连接: ${this.url}`);
    } catch (err) {
      logger.error('[Cache] Redis 连接失败，将使用内存缓存:', (err as Error).message);
      throw err;
    }
  }

  private k(key: string): string {
    return this.prefix + key;
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.client) return null;
    const raw = await this.client.get(this.k(key));
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return raw as unknown as T;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    if (!this.client) return;
    const serialized = typeof value === 'string' ? value : JSON.stringify(value);
    if (ttlSeconds) {
      await this.client.setex(this.k(key), ttlSeconds, serialized);
    } else {
      await this.client.set(this.k(key), serialized);
    }
  }

  async delete(key: string): Promise<boolean> {
    if (!this.client) return false;
    return (await this.client.del(this.k(key))) > 0;
  }

  async remember<T>(key: string, ttlSeconds: number, fetcher: () => Promise<T>): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) return cached;

    const value = await fetcher();
    await this.set(key, value, ttlSeconds);
    return value;
  }

  async keys(pattern: string): Promise<string[]> {
    if (!this.client) return [];
    const fullPattern = this.k(pattern);
    const allKeys: string[] = [];
    let cursor = '0';
    do {
      const [nextCursor, keys] = await this.client.scan(cursor, 'MATCH', fullPattern, 'COUNT', 100);
      cursor = nextCursor;
      allKeys.push(...keys.map(k => k.slice(this.prefix.length)));
    } while (cursor !== '0');
    return allKeys;
  }

  async flush(): Promise<void> {
    if (!this.client) return;
    const keys = await this.client.keys(this.prefix + '*');
    if (keys.length > 0) {
      await this.client.del(...keys);
    }
  }

  async close(): Promise<void> {
    if (this.client) {
      await this.client.quit();
      this.client = null;
      logger.info('[Cache] Redis 连接已关闭');
    }
  }
}

// ================================================================
// 缓存管理器 — 自动选择驱动
// ================================================================

let cacheInstance: CacheDriver | null = null;

export function getCache(): CacheDriver {
  if (!cacheInstance) {
    throw new Error('缓存未初始化，请先调用 initCache()');
  }
  return cacheInstance;
}

export async function initCache(): Promise<CacheDriver> {
  const redisUrl = process.env.REDIS_URL;

  if (redisUrl) {
    try {
      const redisCache = new RedisCacheDriver(redisUrl);
      await redisCache.init();
      cacheInstance = redisCache;
      return cacheInstance;
    } catch {
      logger.warn('[Cache] Redis 不可用，降级为内存缓存');
    }
  }

  // 默认 / 降级：内存缓存
  const memCache = new MemoryCacheDriver(Number(process.env.CACHE_TTL) || 3600);
  await memCache.init();
  cacheInstance = memCache;
  return cacheInstance;
}

// 兼容旧代码的导出
export const cache = {
  get instance(): CacheDriver {
    return getCache();
  },
};
