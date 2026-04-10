/**
 * User 路由 — 集成测试
 */
import { describe, it, expect } from 'vitest'
import app from '../src/app'

describe('User 路由', () => {
  describe('GET /api/users', () => {
    it('未认证应返回 401', async () => {
      const res = await app.request('/api/users')
      expect(res.status).toBe(401)
    })
  })

  describe('GET /api/users/:id', () => {
    it('不存在的用户应返回 404', async () => {
      const res = await app.request('/api/users/00000000-0000-0000-0000-000000000000')
      expect(res.status).toBe(404)
      const body = await res.json()
      expect(body.code).toBe(404)
    })
  })

  describe('POST /api/users/register 参数校验', () => {
    it('缺少必填字段应返回 400', async () => {
      const res = await app.request('/api/users/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      expect([400, 422]).toContain(res.status)
    })

    it('密码太短应返回 400', async () => {
      const res = await app.request('/api/users/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'testuser',
          password: '123',
          nickname: 'Test',
          email: 'test@example.com',
        }),
      })
      expect([400, 422]).toContain(res.status)
    })
  })
})
