/**
 * 缓存管理器
 *
 * 支持多驱动切换：memory / redis / file
 * 统一 API，与业务代码解耦
 *
 * 用法：
 *   import { cache } from '../core/cache/index.js';
 *
 *   await cache.set('key', value, 3600);
 *   const val = await cache.get('key');
 *   await cache.delete('key');
 *   await cache.remember('key', 3600, async () => expensiveQuery());
 */
import { logger } from '../../utils/logger.js';

// ---- 内存驱动 ----
class MemoryDriver {
  constructor() {
    this.store = new Map();
    this.timers = new Map();
  }

  async get(key) {
    const item = this.store.get(key);
    if (!item) return null;
    if (item.expiry && item.expiry < Date.now()) {
      this.delete(key);
      return null;
    }
    return item.value;
  }

  async set(key, value, ttl = 0) {
    // 清除旧定时器
    if (this.timers.has(key)) {
      clearTimeout(this.timers.get(key));
    }

    const expiry = ttl > 0 ? Date.now() + ttl * 1000 : null;
    this.store.set(key, { value, expiry });

    // 设置过期定时器
    if (ttl > 0) {
      const timer = setTimeout(() => this.delete(key), ttl * 1000);
      this.timers.set(key, timer);
    }
  }

  async delete(key) {
    if (this.timers.has(key)) {
      clearTimeout(this.timers.get(key));
      this.timers.delete(key);
    }
    return this.store.delete(key);
  }

  async has(key) {
    const val = await this.get(key);
    return val !== null;
  }

  async flush() {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
    this.store.clear();
  }

  async keys(pattern = '*') {
    const allKeys = [...this.store.keys()];
    if (pattern === '*') return allKeys;

    // 简单 glob 匹配
    const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
    return allKeys.filter(k => regex.test(k));
  }

  getStats() {
    return { driver: 'memory', size: this.store.size };
  }
}

// ---- Redis 驱动 ----
class RedisDriver {
  constructor(options = {}) {
    this.prefix = options.prefix || 'qidot:';
    this.client = null;
    this.options = options;
  }

  async _getClient() {
    if (!this.client) {
      try {
        const { default: Redis } = await import('ioredis');
        this.client = new Redis(this.options.url || process.env.REDIS_URL || 'redis://localhost:6379');
        this.client.on('error', (err) => logger.error('Redis 连接错误:', err.message));
        logger.info('Redis 缓存驱动已连接');
      } catch {
        logger.warn('ioredis 未安装，回退到内存缓存。安装命令: npm install ioredis');
        throw new Error('REDIS_NOT_INSTALLED');
      }
    }
    return this.client;
  }

  async get(key) {
    try {
      const client = await this._getClient();
      const val = await client.get(this.prefix + key);
      return val ? JSON.parse(val) : null;
    } catch {
      return null;
    }
  }

  async set(key, value, ttl = 0) {
    try {
      const client = await this._getClient();
      const serialized = JSON.stringify(value);
      if (ttl > 0) {
        await client.setex(this.prefix + key, ttl, serialized);
      } else {
        await client.set(this.prefix + key, serialized);
      }
    } catch (err) {
      logger.error('Redis SET 错误:', err.message);
    }
  }

  async delete(key) {
    try {
      const client = await this._getClient();
      return (await client.del(this.prefix + key)) > 0;
    } catch {
      return false;
    }
  }

  async has(key) {
    try {
      const client = await this._getClient();
      return (await client.exists(this.prefix + key)) > 0;
    } catch {
      return false;
    }
  }

  async flush() {
    try {
      const client = await this._getClient();
      const keys = await client.keys(this.prefix + '*');
      if (keys.length > 0) await client.del(...keys);
    } catch (err) {
      logger.error('Redis FLUSH 错误:', err.message);
    }
  }

  async keys(pattern = '*') {
    try {
      const client = await this._getClient();
      const rawKeys = await client.keys(this.prefix + pattern);
      return rawKeys.map(k => k.replace(this.prefix, ''));
    } catch {
      return [];
    }
  }

  getStats() {
    return { driver: 'redis', prefix: this.prefix };
  }
}

// ---- 缓存管理器（统一入口） ----
class CacheManager {
  constructor() {
    this.driver = null;
    this.defaultTTL = Number(process.env.CACHE_TTL) || 3600;
  }

  /**
   * 初始化缓存驱动
   */
  async init(driverName = null) {
    const driver = driverName || process.env.CACHE_DRIVER || 'memory';

    switch (driver) {
      case 'redis':
        try {
          this.driver = new RedisDriver();
          await this.driver._getClient(); // 测试连接
        } catch {
          logger.warn('Redis 不可用，回退到内存缓存');
          this.driver = new MemoryDriver();
        }
        break;
      case 'memory':
      default:
        this.driver = new MemoryDriver();
        break;
    }

    logger.info(`缓存驱动初始化: ${this.driver.getStats().driver}`);
    return this;
  }

  async get(key, defaultValue = null) {
    const val = await this.driver.get(key);
    return val !== null ? val : defaultValue;
  }

  async set(key, value, ttl = null) {
    return this.driver.set(key, value, ttl || this.defaultTTL);
  }

  async delete(key) {
    return this.driver.delete(key);
  }

  async has(key) {
    return this.driver.has(key);
  }

  async flush() {
    return this.driver.flush();
  }

  async keys(pattern) {
    return this.driver.keys(pattern);
  }

  /**
   * 缓存记忆：有缓存返回缓存，无缓存执行回调并缓存结果
   */
  async remember(key, ttl, callback) {
    let value = await this.get(key);
    if (value !== null) return value;

    value = await callback();
    if (value !== null && value !== undefined) {
      await this.set(key, value, ttl);
    }
    return value;
  }

  /**
   * 缓存标签（仅内存驱动支持）
   */
  async taggedSet(tag, key, value, ttl) {
    const tagKey = `tag:${tag}`;
    const taggedKeys = (await this.get(tagKey)) || [];
    if (!taggedKeys.includes(key)) {
      taggedKeys.push(key);
      await this.set(tagKey, taggedKeys);
    }
    return this.set(key, value, ttl);
  }

  async taggedFlush(tag) {
    const tagKey = `tag:${tag}`;
    const taggedKeys = (await this.get(tagKey)) || [];
    for (const key of taggedKeys) {
      await this.delete(key);
    }
    await this.delete(tagKey);
  }

  getStats() {
    return this.driver?.getStats() || { driver: 'none' };
  }
}

// ---- 单例 ----
export const cache = new CacheManager();
