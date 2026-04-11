/**
 * Cache Service 测试 — MemoryCache 驱动
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'

// 直接测试 MemoryCache — 通过 initCache 降级机制
describe('MemoryCache', () => {
  let cache: any

  beforeEach(async () => {
    // 确保没有 REDIS_URL → 使用内存缓存
    delete process.env.REDIS_URL
    delete process.env.REDIS_SENTINEL_HOSTS

    // 重置缓存实例（模块级变量）
    vi.resetModules()
    const cacheModule = await import('../../src/services/cache')
    // 强制重新初始化
    ;(cacheModule as any).cacheInstance = null
    cache = await cacheModule.initCache()
  })

  it('set 和 get 基本读写', async () => {
    await cache.set('key1', 'value1')
    expect(await cache.get('key1')).toBe('value1')
  })

  it('get 不存在的 key 返回 null', async () => {
    expect(await cache.get('nonexistent')).toBeNull()
  })

  it('set 带 TTL 过期后返回 null', async () => {
    await cache.set('expire_key', 'temp', 1) // 1 秒 TTL
    expect(await cache.get('expire_key')).toBe('temp')
    // 等待过期
    await new Promise((r) => setTimeout(r, 1100))
    expect(await cache.get('expire_key')).toBeNull()
  })

  it('delete 删除 key', async () => {
    await cache.set('to_delete', 'value')
    await cache.delete('to_delete')
    expect(await cache.get('to_delete')).toBeNull()
  })

  it('keys 按模式匹配', async () => {
    await cache.set('user:1', 'a')
    await cache.set('user:2', 'b')
    await cache.set('post:1', 'c')
    const keys = await cache.keys('user:*')
    expect(keys).toContain('user:1')
    expect(keys).toContain('user:2')
    expect(keys).not.toContain('post:1')
  })

  it('remember 缓存未命中时调用 fetcher', async () => {
    const fetcher = vi.fn().mockResolvedValue({ data: 'fetched' })
    const result = await cache.remember('cache_key', 60, fetcher)
    expect(result).toEqual({ data: 'fetched' })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('remember 缓存命中时不调用 fetcher', async () => {
    await cache.set('cached_key', JSON.stringify({ data: 'cached' }), 300)
    const fetcher = vi.fn().mockResolvedValue({ data: 'new' })
    const result = await cache.remember('cached_key', 300, fetcher)
    expect(result).toEqual({ data: 'cached' })
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('flush 清空所有缓存', async () => {
    await cache.set('a', '1')
    await cache.set('b', '2')
    await cache.flush()
    expect(await cache.get('a')).toBeNull()
    expect(await cache.get('b')).toBeNull()
  })

  it('driverType 为 memory', () => {
    expect(cache.driverType).toBe('memory')
  })
})
