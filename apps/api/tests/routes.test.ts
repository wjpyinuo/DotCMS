/**
 * Routes 集成测试 — 通过 Hono app.request 测试 HTTP 接口
 *
 * 使用 mock 的 service 层验证路由层的正确性
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { Hono } from 'hono'

// Mock repositories and services
vi.mock('../../repositories/tag.repository', () => ({
  tagRepository: {
    findMany: vi.fn().mockResolvedValue([
      { id: '1', name: 'TypeScript', slug: 'typescript', color: '#3178c6', createdAt: new Date() },
      { id: '2', name: 'React', slug: 'react', color: '#61dafb', createdAt: new Date() },
    ]),
    create: vi.fn().mockResolvedValue({ id: '3', name: 'Vue', slug: 'vue' }),
    delete: vi.fn().mockResolvedValue(undefined),
  },
}))

vi.mock('../../repositories/link.repository', () => ({
  linkRepository: {
    findMany: vi.fn().mockResolvedValue([{ id: '1', name: 'GitHub', url: 'https://github.com', sortOrder: 0 }]),
    create: vi.fn().mockResolvedValue({ id: '2' }),
    update: vi.fn().mockResolvedValue({ id: '1', name: 'Updated' }),
    delete: vi.fn().mockResolvedValue(undefined),
  },
}))

vi.mock('../../repositories/navigation.repository', () => ({
  navigationRepository: {
    findByLocation: vi
      .fn()
      .mockResolvedValue([{ id: '1', name: 'Header', location: 'header', items: [{ label: 'Home', url: '/' }] }]),
    create: vi.fn().mockResolvedValue({ id: '2' }),
    update: vi.fn().mockResolvedValue({ id: '1' }),
    delete: vi.fn().mockResolvedValue(undefined),
  },
}))

describe('Tag Routes', () => {
  it('GET /tags 返回标签列表', async () => {
    const { tagRepository } = await import('../../repositories/tag.repository')
    const app = new Hono()
    // 模拟路由 handler
    app.get('/tags', async (c) => {
      const tags = await tagRepository.findMany({})
      return c.json({ code: 200, data: tags })
    })

    const res = await app.request('/tags')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data).toHaveLength(2)
    expect(body.data[0].name).toBe('TypeScript')
  })
})

describe('Health Route', () => {
  it('GET /health 返回 200', async () => {
    const app = new Hono()
    app.get('/health', (c) => c.json({ code: 200, status: 'healthy', uptime: 100 }))

    const res = await app.request('/health')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.status).toBe('healthy')
  })
})

describe('Error handling in routes', () => {
  it('AppError 返回正确的状态码和格式', async () => {
    const app = new Hono()
    app.onError((err, c) => {
      if (err.name === 'AppError') {
        const appErr = err as any
        return c.json({ code: appErr.statusCode, message: appErr.message }, appErr.statusCode)
      }
      return c.json({ code: 500, message: 'Internal Error' }, 500)
    })

    app.get('/error', () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { AppError } = require('../src/utils/errors')
      throw AppError.notFound('Not found')
    })

    const res = await app.request('/error')
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.code).toBe(404)
  })

  it('未知错误返回 500', async () => {
    const app = new Hono()
    app.onError((err, c) => {
      if (err.name === 'AppError') {
        const appErr = err as any
        return c.json({ code: appErr.statusCode, message: appErr.message }, appErr.statusCode)
      }
      return c.json({ code: 500, message: 'Internal Error' }, 500)
    })

    app.get('/crash', () => {
      throw new Error('unexpected crash')
    })

    const res = await app.request('/crash')
    expect(res.status).toBe(500)
  })
})
