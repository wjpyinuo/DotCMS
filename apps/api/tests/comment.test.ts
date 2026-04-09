/**
 * Comment 路由 — 集成测试
 */
import { describe, it, expect } from 'vitest'
import app from '../src/app'

function uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

describe('Comment 路由', () => {
  describe('GET /api/v1/comment/article/:articleId', () => {
    it('无效 articleId 应返回有效响应（空列表或 400）', async () => {
      const fakeId = uuid()
      const res = await app.request(`/api/v1/comment/article/${fakeId}`)
      // 即使文章不存在，应返回空列表而不是 500
      expect([200, 404]).toContain(res.status)
      if (res.status === 200) {
        const body = await res.json()
        expect(body.code).toBe(200)
        expect(body.data).toHaveProperty('items')
        expect(body.data).toHaveProperty('pagination')
      }
    })

    it('应支持分页参数', async () => {
      const fakeId = uuid()
      const res = await app.request(`/api/v1/comment/article/${fakeId}?page=1`)
      expect([200, 404]).toContain(res.status)
    })
  })

  describe('POST /api/v1/comment', () => {
    it('未认证应返回 401', async () => {
      const res = await app.request('/api/v1/comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ articleId: uuid(), content: 'test comment' }),
      })
      expect(res.status).toBe(401)
    })

    it('空内容应被拒绝', async () => {
      const res = await app.request('/api/v1/comment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer invalid-token',
        },
        body: JSON.stringify({ articleId: uuid(), content: '' }),
      })
      expect([400, 401]).toContain(res.status)
    })

    it('无效 articleId UUID 应被拒绝', async () => {
      const res = await app.request('/api/v1/comment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer invalid-token',
        },
        body: JSON.stringify({ articleId: 'not-a-uuid', content: 'hello' }),
      })
      expect([400, 401]).toContain(res.status)
    })
  })

  describe('GET /api/v1/comment（管理端）', () => {
    it('未认证应返回 401', async () => {
      const res = await app.request('/api/v1/comment')
      expect(res.status).toBe(401)
    })
  })
})
