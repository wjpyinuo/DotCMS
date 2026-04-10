/**
 * Page 路由 — 集成测试
 */
import { describe, it, expect } from 'vitest'
import app from '../src/app'

describe('Page 路由', () => {
  describe('GET /api/pages', () => {
    it('应返回页面列表', async () => {
      const res = await app.request('/api/pages')
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.code).toBe(200)
      expect(body.data).toHaveProperty('items')
      expect(Array.isArray(body.data.items)).toBe(true)
    })

    it('应支持分页', async () => {
      const res = await app.request('/api/pages?page=1&pageSize=2')
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.data.pagination.pageSize).toBe(2)
    })
  })

  describe('POST /api/pages', () => {
    it('未认证应返回 401', async () => {
      const res = await app.request('/api/pages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Test', slug: 'test', content: 'test' }),
      })
      expect(res.status).toBe(401)
    })
  })

  describe('GET /api/pages/:id', () => {
    it('不存在的页面应返回 404', async () => {
      const res = await app.request('/api/pages/00000000-0000-0000-0000-000000000000')
      expect(res.status).toBe(404)
    })
  })
})
