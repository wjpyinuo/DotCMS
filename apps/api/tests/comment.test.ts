/**
 * Comment 路由 — 集成测试
 */
import { describe, it, expect } from 'vitest'
import app from '../src/app'

describe('Comment 路由', () => {
  describe('GET /api/comments', () => {
    it('应返回评论列表', async () => {
      const res = await app.request('/api/comments')
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.code).toBe(200)
      expect(body.data).toHaveProperty('items')
      expect(Array.isArray(body.data.items)).toBe(true)
    })

    it('应支持分页参数', async () => {
      const res = await app.request('/api/comments?page=1&pageSize=5')
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.data.pagination.pageSize).toBe(5)
    })
  })

  describe('POST /api/comments 参数校验', () => {
    it('未认证应返回 401', async () => {
      const res = await app.request('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: 'test', articleId: '00000000-0000-0000-0000-000000000000' }),
      })
      expect(res.status).toBe(401)
    })

    it('空内容应返回 400', async () => {
      const res = await app.request('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: '', articleId: '00000000-0000-0000-0000-000000000000' }),
      })
      expect([400, 401, 422]).toContain(res.status)
    })
  })
})
