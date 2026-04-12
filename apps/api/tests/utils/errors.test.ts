import { describe, it, expect } from 'vitest'
import { AppError } from '../../src/utils/errors'

describe('AppError', () => {
  it('创建基本错误', () => {
    const err = new AppError(404, '资源不存在', 'NOT_FOUND')
    expect(err.statusCode).toBe(404)
    expect(err.message).toBe('资源不存在')
    expect(err.errorCode).toBe('NOT_FOUND')
    expect(err).toBeInstanceOf(Error)
    expect(err).toBeInstanceOf(AppError)
  })

  it('默认 errorCode 为 INTERNAL_ERROR', () => {
    const err = new AppError(500, 'fail')
    expect(err.errorCode).toBe('INTERNAL_ERROR')
  })

  it('静态工厂: badRequest', () => {
    const err = AppError.badRequest()
    expect(err.statusCode).toBe(400)
    expect(err.errorCode).toBe('BAD_REQUEST')
  })

  it('静态工厂: unauthorized', () => {
    const err = AppError.unauthorized()
    expect(err.statusCode).toBe(401)
    expect(err.errorCode).toBe('UNAUTHORIZED')
  })

  it('静态工厂: forbidden', () => {
    const err = AppError.forbidden()
    expect(err.statusCode).toBe(403)
    expect(err.errorCode).toBe('FORBIDDEN')
  })

  it('静态工厂: notFound', () => {
    const err = AppError.notFound()
    expect(err.statusCode).toBe(404)
    expect(err.errorCode).toBe('NOT_FOUND')
  })

  it('静态工厂: conflict', () => {
    const err = AppError.conflict()
    expect(err.statusCode).toBe(409)
    expect(err.errorCode).toBe('CONFLICT')
  })

  it('静态工厂: tooManyRequests', () => {
    const err = AppError.tooManyRequests()
    expect(err.statusCode).toBe(429)
    expect(err.errorCode).toBe('TOO_MANY_REQUESTS')
  })

  it('静态工厂: internal', () => {
    const err = AppError.internal()
    expect(err.statusCode).toBe(500)
    expect(err.errorCode).toBe('INTERNAL_ERROR')
  })

  it('静态工厂支持自定义消息', () => {
    const err = AppError.notFound('用户不存在')
    expect(err.message).toBe('用户不存在')
  })

  it('toLocalizedMessage 回退到原始消息', () => {
    const err = new AppError(400, 'custom error', 'CUSTOM_CODE')
    const msg = err.toLocalizedMessage('zh-CN')
    expect(msg).toBe('custom error')
  })

  it('name 属性为 AppError', () => {
    const err = AppError.badRequest()
    expect(err.name).toBe('AppError')
  })
})
