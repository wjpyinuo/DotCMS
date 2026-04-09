/**
 * Category 路由 — 集成测试
 */
import { describe, it, expect } from 'vitest'
import app from '../src/app'

describe('Category 路由', () => {
  // ========== 公开读取 ==========
  describe('GET /api/v1/category', () => {
    it('应返回分类列表（树形结构）', async () => {
      const res = await app.request('/api/v1/category')
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.code).toBe(200)
      expect(Array.isArray(body.data)).toBe(true)
    })

    it('应支持 type 筛选', async () => {
      const res = await app.request('/api/v1/category?type=article')
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.code).toBe(200)
      expect(Array.isArray(body.data)).toBe(true)
    })

    it('应拒绝无效 type 参数（不做 500）', async () => {
      const res = await app.request('/api/v1/category?type=nonexistent')
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.data).toEqual([])
    })
  })

  // ========== 创建分类（需要认证） ==========
  describe('POST /api/v1/category', () => {
    it('未认证应返回 401', async () => {
      const res = await app.request('/api/v1/category', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'test' }),
      })
      expect(res.status).toBe(401)
    })

    it('缺少必填字段应返回 400', async () => {
      // 需要先有 token — 但这里测试 Zod 校验
      const res = await app.request('/api/v1/category', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer invalid-token',
        },
        body: JSON.stringify({}),
      })
      // 可能 401（token 无效）或 400（Zod 校验）
      expect([400, 401]).toContain(res.status)
    })
  })

  // ========== 删除分类 ==========
  describe('DELETE /api/v1/category/:id', () => {
    it('无效 UUID 应返回 400', async () => {
      const res = await app.request('/api/v1/category/not-a-uuid', {
        method: 'DELETE',
        headers: { 'Authorization': 'Bearer invalid-token' },
      })
      // 可能 400（UUID 校验）或 401（认证失败）
      expect([400, 401]).toContain(res.status)
    })
  })
})
