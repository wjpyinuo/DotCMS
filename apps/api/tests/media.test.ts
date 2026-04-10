/**
 * Media 路由 — 集成测试
 */
import { describe, it, expect } from 'vitest'
import app from '../src/app'

describe('Media 路由', () => {
  describe('GET /api/media', () => {
    it('未认证应返回 401', async () => {
      const res = await app.request('/api/media')
      expect(res.status).toBe(401)
    })
  })

  describe('POST /api/media/upload', () => {
    it('未认证应返回 401', async () => {
      const formData = new FormData()
      formData.append('file', new Blob(['test'], { type: 'text/plain' }), 'test.txt')
      const res = await app.request('/api/media/upload', {
        method: 'POST',
        body: formData,
      })
      expect(res.status).toBe(401)
    })
  })

  describe('GET /api/media/stats', () => {
    it('未认证应返回 401', async () => {
      const res = await app.request('/api/media/stats')
      expect(res.status).toBe(401)
    })
  })
})
