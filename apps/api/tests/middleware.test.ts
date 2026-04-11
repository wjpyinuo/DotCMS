/**
 * Middleware 测试 — csrf, api-version, idempotent, log
 */
import { describe, it, expect, vi } from 'vitest'
import { Hono } from 'hono'
import { csrfGuard, csrfTokenEndpoint } from '../src/middleware/csrf'
import { apiVersionMiddleware } from '../src/middleware/api-version'

// ---- CSRF ----
describe('CSRF middleware', () => {
  it('GET 请求跳过 CSRF 检查', async () => {
    const app = new Hono()
    app.use('*', csrfGuard())
    app.get('/test', (c) => c.json({ ok: true }))

    const res = await app.request('/test')
    expect(res.status).toBe(200)
  })

  it('缺少 CSRF token 返回 403', async () => {
    const app = new Hono()
    app.use('*', csrfGuard())
    app.post('/test', (c) => c.json({ ok: true }))

    const res = await app.request('/test', { method: 'POST' })
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body.code).toBe(403)
  })

  it('token 与 cookie 不匹配返回 403', async () => {
    const app = new Hono()
    app.use('*', csrfGuard())
    app.post('/test', (c) => c.json({ ok: true }))

    const res = await app.request('/test', {
      method: 'POST',
      headers: {
        'X-CSRF-Token': 'token_a',
        Cookie: 'csrf_token=token_b',
      },
    })
    expect(res.status).toBe(403)
  })

  it('token 与 cookie 匹配通过', async () => {
    const app = new Hono()
    app.use('*', csrfGuard())
    app.post('/test', (c) => c.json({ ok: true }))

    const res = await app.request('/test', {
      method: 'POST',
      headers: {
        'X-CSRF-Token': 'same_token',
        Cookie: 'csrf_token=same_token',
      },
    })
    expect(res.status).toBe(200)
  })

  it('XSRF-Token header 也能通过', async () => {
    const app = new Hono()
    app.use('*', csrfGuard())
    app.post('/test', (c) => c.json({ ok: true }))

    const res = await app.request('/test', {
      method: 'POST',
      headers: {
        'X-XSRF-Token': 'token123',
        Cookie: 'csrf_token=token123',
      },
    })
    expect(res.status).toBe(200)
  })

  it('csrfTokenEndpoint 返回 token 并设置 cookie', async () => {
    const app = new Hono()
    app.get('/csrf', csrfTokenEndpoint())

    const res = await app.request('/csrf')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.code).toBe(200)
    expect(body.data.token).toHaveLength(64) // 32 bytes hex = 64 chars
    const cookie = res.headers.get('Set-Cookie')
    expect(cookie).toContain('csrf_token=')
    expect(cookie).toContain('SameSite=Strict')
    expect(cookie).toContain('HttpOnly')
  })
})

// ---- API Version ----
describe('API Version middleware', () => {
  it('从路径提取版本号', async () => {
    const app = new Hono()
    app.use('*', apiVersionMiddleware())
    app.get('/api/v1/test', (c) => {
      return c.json({ version: c.get('apiVersion') })
    })

    const res = await app.request('/api/v1/test')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.version).toBe('v1')
  })

  it('响应头包含 X-API-Version', async () => {
    const app = new Hono()
    app.use('*', apiVersionMiddleware())
    app.get('/api/v1/test', (c) => c.json({ ok: true }))

    const res = await app.request('/api/v1/test')
    expect(res.headers.get('X-API-Version')).toBe('v1')
  })

  it('非 API 路径使用默认版本', async () => {
    const app = new Hono()
    app.use('*', apiVersionMiddleware())
    app.get('/health', (c) => {
      return c.json({ version: c.get('apiVersion') })
    })

    const res = await app.request('/health')
    const body = await res.json()
    expect(body.version).toBe('v1') // CURRENT_API_VERSION
  })
})

// ---- Error Middleware ----
describe('Error handling', () => {
  it('捕获 AppError 返回正确状态码', async () => {
    // 动态导入避免循环依赖
    const { errorHandler } = await import('../src/middleware/error')
    const { AppError } = await import('../src/utils/errors')

    const app = new Hono()
    app.onError(errorHandler())
    app.get('/test', () => {
      throw AppError.notFound('用户不存在')
    })

    const res = await app.request('/test')
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.code).toBe(404)
    expect(body.message).toBe('用户不存在')
  })

  it('捕获未知错误返回 500', async () => {
    const { errorHandler } = await import('../src/middleware/error')

    const app = new Hono()
    app.onError(errorHandler())
    app.get('/test', () => {
      throw new Error('unexpected')
    })

    const res = await app.request('/test')
    expect(res.status).toBe(500)
    const body = await res.json()
    expect(body.code).toBe(500)
  })
})
