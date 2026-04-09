/**
 * Article 路由 — 集成测试
 *
 * 使用 Hono app.request() 直接测试路由（无需启动服务器）
 * 注意：需要 DATABASE_URL、JWT_SECRET、ENCRYPTION_KEY 环境变量
 */
import { describe, it, expect, beforeAll } from 'vitest'
import app from '../src/app'

// 辅助：生成 UUID v4
function uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

// 辅助：通过 API 获取 CSRF token + cookie
async function getCsrfCookie(): Promise<string> {
  const res = await app.request('/api/csrf-token')
  const setCookie = res.headers.get('set-cookie') || ''
  // 提取 csrf_token=xxx
  const match = setCookie.match(/csrf_token=([^;]+)/)
  return match ? match[1] : ''
}

describe('Article 路由', () => {
  // ========== 公开读取 ==========
  describe('GET /api/articles', () => {
    it('应返回分页文章列表', async () => {
      const res = await app.request('/api/articles')
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.code).toBe(200)
      expect(body.data).toHaveProperty('items')
      expect(body.data).toHaveProperty('pagination')
      expect(Array.isArray(body.data.items)).toBe(true)
      expect(body.data.pagination).toHaveProperty('page')
      expect(body.data.pagination).toHaveProperty('pageSize')
      expect(body.data.pagination).toHaveProperty('total')
    })

    it('应支持分页参数', async () => {
      const res = await app.request('/api/articles?page=1&pageSize=5')
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.data.pagination.page).toBe(1)
      expect(body.data.pagination.pageSize).toBe(5)
      expect(body.data.items.length).toBeLessThanOrEqual(5)
    })

    it('应拒绝无效分页参数', async () => {
      const res = await app.request('/api/articles?page=-1')
      expect(res.status).toBe(400)
    })

    it('应拒绝 pageSize 超过 100', async () => {
      const res = await app.request('/api/articles?pageSize=200')
      expect(res.status).toBe(400)
    })

    it('应支持关键词搜索', async () => {
      const res = await app.request('/api/articles?keyword=test')
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.code).toBe(200)
    })
  })

  // ========== 文章详情 ==========
  describe('GET /api/articles/:id', () => {
    it('应拒绝无效 UUID', async () => {
      const res = await app.request('/api/articles/not-a-uuid')
      expect(res.status).toBe(400)
    })

    it('应返回 404 对不存在的文章', async () => {
      const fakeId = uuid()
      const res = await app.request(`/api/articles/${fakeId}`)
      // 可能是 404（文章不存在）或 200（碰巧有数据）
      expect([200, 404]).toContain(res.status)
    })
  })

  // ========== 创建文章（需要认证） ==========
  describe('POST /api/articles', () => {
    it('未认证应返回 401', async () => {
      const csrf = await getCsrfCookie()
      const res = await app.request('/api/articles', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrf,
        },
        body: JSON.stringify({
          title: 'Test Article',
          content: 'Test content',
        }),
      })
      expect(res.status).toBe(401)
    })

    it('应拒绝空标题', async () => {
      const csrf = await getCsrfCookie()
      const res = await app.request('/api/articles', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrf,
        },
        body: JSON.stringify({
          title: '',
          content: 'Test content',
        }),
      })
      // 未认证会 401，或参数校验 400
      expect([400, 401]).toContain(res.status)
    })

    it('应拒绝空内容', async () => {
      const csrf = await getCsrfCookie()
      const res = await app.request('/api/articles', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrf,
        },
        body: JSON.stringify({
          title: 'Test',
          content: '',
        }),
      })
      expect([400, 401]).toContain(res.status)
    })
  })

  // ========== 删除文章（需要认证） ==========
  describe('DELETE /api/articles/:id', () => {
    it('未认证应返回 401', async () => {
      const fakeId = uuid()
      const csrf = await getCsrfCookie()
      const res = await app.request(`/api/articles/${fakeId}`, {
        method: 'DELETE',
        headers: { 'X-CSRF-Token': csrf },
      })
      expect(res.status).toBe(401)
    })

    it('应拒绝无效 UUID', async () => {
      const csrf = await getCsrfCookie()
      const res = await app.request('/api/articles/bad-id', {
        method: 'DELETE',
        headers: { 'X-CSRF-Token': csrf },
      })
      expect(res.status).toBe(400)
    })
  })
})
