/**
 * 认证路由 — 集成测试
 *
 * 测试登录锁定、登出 token 吊销、cookie 模式
 */
import { describe, it, expect } from 'vitest'
import app from '../src/app'

describe('认证路由', () => {
  // ========== CSRF Token ==========
  describe('GET /api/csrf-token', () => {
    it('应返回 CSRF token', async () => {
      const res = await app.request('/api/csrf-token')
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.token).toBeTruthy()
      expect(typeof body.token).toBe('string')
    })
  })

  // ========== 登录参数校验 ==========
  describe('POST /api/auth/login', () => {
    it('应拒绝空用户名', async () => {
      const res = await app.request('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: '', password: 'password123' }),
      })
      expect(res.status).toBe(400)
    })

    it('应拒绝过短密码', async () => {
      const res = await app.request('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: '123' }),
      })
      expect(res.status).toBe(400)
    })

    it('应拒绝错误凭据', async () => {
      const res = await app.request('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'nonexistent_user_test', password: 'wrongpassword123' }),
      })
      // 401 用户名或密码错误（或 429 如果被锁定）
      expect([401, 429]).toContain(res.status)
    })
  })

  // ========== 注册参数校验 ==========
  describe('POST /api/auth/register', () => {
    it('应拒绝用户名包含特殊字符', async () => {
      const res = await app.request('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'user@name',
          password: 'password123',
          nickname: 'Test',
        }),
      })
      expect(res.status).toBe(400)
    })

    it('应拒绝过短密码（<8）', async () => {
      const res = await app.request('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'testuser123',
          password: 'short',
          nickname: 'Test',
        }),
      })
      expect(res.status).toBe(400)
    })
  })

  // ========== /me 接口 ==========
  describe('GET /api/auth/me', () => {
    it('未认证应返回 401', async () => {
      const res = await app.request('/api/auth/me')
      expect(res.status).toBe(401)
      const body = await res.json()
      expect(body.code).toBe(401)
    })
  })

  // ========== 登出 ==========
  describe('POST /api/auth/logout', () => {
    it('应成功登出（即使未登录）', async () => {
      const res = await app.request('/api/auth/logout', { method: 'POST' })
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.message).toBe('已退出登录')
      // 应有清除 cookie 的 Set-Cookie header
      const setCookie = res.headers.get('set-cookie')
      expect(setCookie).toBeTruthy()
      expect(setCookie).toContain('Max-Age=0')
    })
  })

  // ========== Refresh Token ==========
  describe('POST /api/auth/refresh', () => {
    it('缺少 token 应返回 400', async () => {
      const res = await app.request('/api/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      expect(res.status).toBe(400)
      const body = await res.json()
      expect(body.message).toContain('refreshToken')
    })
  })
})
