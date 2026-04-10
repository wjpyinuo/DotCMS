/**
 * Member 路由 — 集成测试
 */
import { describe, it, expect } from 'vitest'
import app from '../src/app'

describe('Member 路由', () => {
  describe('GET /api/members', () => {
    it('未认证应返回 401', async () => {
      const res = await app.request('/api/members')
      expect(res.status).toBe(401)
    })
  })

  describe('GET /api/members/:id', () => {
    it('未认证应返回 401', async () => {
      const res = await app.request('/api/members/00000000-0000-0000-0000-000000000000')
      expect(res.status).toBe(401)
    })
  })

  describe('POST /api/members/:id/points', () => {
    it('未认证应返回 401', async () => {
      const res = await app.request('/api/members/00000000-0000-0000-0000-000000000000/points', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ points: 100, reason: 'test' }),
      })
      expect(res.status).toBe(401)
    })
  })
})
