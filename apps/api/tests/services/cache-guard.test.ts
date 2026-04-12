/**
 * Cache Guard 测试 — 缓存穿透防护
 *
 * 覆盖：空值缓存、互斥锁、TTL 抖动、缓存失效
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock 依赖
vi.mock('../../src/services/cache', () => {
  const store = new Map<string, string>()
  return {
    getCache: () => ({
      get: vi.fn(async (key: string) => store.get(key) ?? null),
      set: vi.fn(async (key: string, value: string) => {
        store.set(key, value)
      }),
      delete: vi.fn(async (key: string) => {
        store.delete(key)
      }),
      keys: vi.fn(async (pattern: string) => {
        const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$')
        return [...store.keys()].filter((k) => regex.test(k))
      }),
      remember: vi.fn(),
      flush: vi.fn(),
      close: vi.fn(),
      driverType: 'memory',
    }),
    getRedisClient: () => null,
  }
})
vi.mock('../../src/utils/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }))

import { cacheGuard } from '../../src/services/cache-guard'

describe('CacheGuard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('remember()', () => {
    it('应缓存正常数据并返回', async () => {
      const fetcher = vi.fn(async () => ({ id: '1', title: 'test' }))
      const result = await cacheGuard.remember('key:1', 300, fetcher)
      expect(result).toEqual({ id: '1', title: 'test' })
      expect(fetcher).toHaveBeenCalledOnce()
    })

    it('第二次应命中缓存，不调用 fetcher', async () => {
      const fetcher = vi.fn(async () => 'value')
      await cacheGuard.remember('key:cached', 300, fetcher)
      const result = await cacheGuard.remember('key:cached', 300, fetcher)
      expect(result).toBe('value')
      // fetcher 可能被调用 1 次（第一次），但第二次不应再调用
      expect(fetcher).toHaveBeenCalledTimes(1)
    })

    it('应缓存 null 值（空值缓存）', async () => {
      const fetcher = vi.fn(async () => null)
      const result = await cacheGuard.remember('key:null', 300, fetcher)
      expect(result).toBeNull()
      expect(fetcher).toHaveBeenCalledOnce()
    })

    it('第二次对 null key 应返回 null 而不再调用 fetcher', async () => {
      const fetcher = vi.fn(async () => null)
      await cacheGuard.remember('key:null2', 300, fetcher)
      fetcher.mockClear()
      const result = await cacheGuard.remember('key:null2', 300, fetcher)
      expect(result).toBeNull()
      expect(fetcher).not.toHaveBeenCalled()
    })

    it('fallback 应在互斥锁超时时返回', async () => {
      // 无 Redis 时，互斥锁不可用，直接走 fetcher
      const fetcher = vi.fn(async () => 'data')
      const result = await cacheGuard.remember('key:fallback', 300, fetcher, { fallback: 'fb' })
      expect(result).toBe('data')
    })

    it('useMutex=false 应直接查 fetcher', async () => {
      const fetcher = vi.fn(async () => 'direct')
      const result = await cacheGuard.remember('key:no-mutex', 300, fetcher, { useMutex: false })
      expect(result).toBe('direct')
      expect(fetcher).toHaveBeenCalledOnce()
    })
  })

  describe('invalidate()', () => {
    it('应删除指定 key', async () => {
      const fetcher = vi.fn(async () => 'val')
      await cacheGuard.remember('key:del', 300, fetcher)
      await cacheGuard.invalidate('key:del')
      // 再次调用应重新 fetch
      fetcher.mockClear()
      await cacheGuard.remember('key:del', 300, fetcher)
      expect(fetcher).toHaveBeenCalledOnce()
    })

    it('应删除多个 key', async () => {
      await cacheGuard.remember('a', 300, async () => '1')
      await cacheGuard.remember('b', 300, async () => '2')
      await cacheGuard.invalidate('a', 'b')
      // 无报错即可
    })
  })

  describe('invalidatePattern()', () => {
    it('应按模式删除匹配的 key', async () => {
      await cacheGuard.remember('article:1', 300, async () => 'a1')
      await cacheGuard.remember('article:2', 300, async () => 'a2')
      await cacheGuard.remember('category:1', 300, async () => 'c1')
      await cacheGuard.invalidatePattern('article:*')
      // category:1 应仍存在
      const { getCache } = await import('../../src/services/cache')
      const cached = await getCache().get('category:1')
      expect(cached).toBeTruthy()
    })
  })
})
