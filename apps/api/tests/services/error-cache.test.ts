/**
 * 错误处理 + 缓存系统测试
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../src/utils/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

describe('AppError 统一错误', () => {
  it('badRequest 创建 400 错误', async () => {
    const { AppError } = await import('../../src/utils/errors')
    const err = AppError.badRequest('参数错误')
    expect(err.statusCode).toBe(400)
    expect(err.errorCode).toBe('BAD_REQUEST')
    expect(err.message).toBe('参数错误')
  })

  it('unauthorized 创建 401 错误', async () => {
    const { AppError } = await import('../../src/utils/errors')
    const err = AppError.unauthorized()
    expect(err.statusCode).toBe(401)
    expect(err.errorCode).toBe('UNAUTHORIZED')
  })

  it('forbidden 创建 403 错误', async () => {
    const { AppError } = await import('../../src/utils/errors')
    const err = AppError.forbidden()
    expect(err.statusCode).toBe(403)
  })

  it('notFound 创建 404 错误', async () => {
    const { AppError } = await import('../../src/utils/errors')
    const err = AppError.notFound('用户不存在')
    expect(err.statusCode).toBe(404)
    expect(err.message).toBe('用户不存在')
  })

  it('tooManyRequests 创建 429 错误', async () => {
    const { AppError } = await import('../../src/utils/errors')
    const err = AppError.tooManyRequests()
    expect(err.statusCode).toBe(429)
    expect(err.errorCode).toBe('TOO_MANY_REQUESTS')
  })

  it('internal 创建 500 错误', async () => {
    const { AppError } = await import('../../src/utils/errors')
    const err = AppError.internal()
    expect(err.statusCode).toBe(500)
    expect(err.errorCode).toBe('INTERNAL_ERROR')
  })

  it('conflict 创建 409 错误', async () => {
    const { AppError } = await import('../../src/utils/errors')
    const err = AppError.conflict('资源已存在')
    expect(err.statusCode).toBe(409)
    expect(err.errorCode).toBe('CONFLICT')
  })

  it('所有错误都是 Error 实例', async () => {
    const { AppError } = await import('../../src/utils/errors')
    const err = AppError.badRequest()
    expect(err).toBeInstanceOf(Error)
    expect(err).toBeInstanceOf(AppError)
  })
})

describe('MemoryCache 内存缓存', () => {
  it('set + get 基本存取', async () => {
    const { initCache, getCache } = await import('../../src/services/cache')
    await initCache()
    const cache = getCache()

    await cache.set('test-key', JSON.stringify({ hello: 'world' }), 60)
    const val = await cache.get('test-key')
    expect(val).toBe(JSON.stringify({ hello: 'world' }))
  })

  it('get 不存在的 key 返回 null', async () => {
    const { getCache } = await import('../../src/services/cache')
    const cache = getCache()

    const val = await cache.get('non-existent-key-' + Date.now())
    expect(val).toBeNull()
  })

  it('delete 删除缓存', async () => {
    const { getCache } = await import('../../src/services/cache')
    const cache = getCache()

    await cache.set('del-key', 'value', 60)
    await cache.delete('del-key')
    const val = await cache.get('del-key')
    expect(val).toBeNull()
  })

  it('remember 缓存穿透保护', async () => {
    const { getCache } = await import('../../src/services/cache')
    const cache = getCache()

    let callCount = 0
    const fetcher = async () => {
      callCount++
      return { data: 'fetched' }
    }

    const result1 = await cache.remember('remember-key', 60, fetcher)
    expect(result1).toEqual({ data: 'fetched' })
    expect(callCount).toBe(1)

    // 第二次应从缓存获取，不调用 fetcher
    const result2 = await cache.remember('remember-key', 60, fetcher)
    expect(result2).toEqual({ data: 'fetched' })
    expect(callCount).toBe(1) // 未增加
  })
})
