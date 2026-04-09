/**
 * Health + Tag + Body Limit — 集成测试
 */
import { describe, it, expect } from 'vitest'
import app from '../src/app'

describe('Health 路由', () => {
  it('GET /health 应返回健康状态', async () => {
    const res = await app.request('/health')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.code).toBe(200)
    expect(body.status).toBe('healthy')
    expect(body).toHaveProperty('version')
    expect(body).toHaveProperty('uptime')
    expect(body).toHaveProperty('memory')
  })

  it('GET /health/ready 应返回就绪状态', async () => {
    const res = await app.request('/health/ready')
    const body = await res.json()
    expect(body).toHaveProperty('status')
    expect(body).toHaveProperty('checks')
    expect(body.checks).toHaveProperty('db')
    // status 可能是 ready 或 degraded（取决于测试环境的 DB/Redis 状态）
    expect(['ready', 'degraded']).toContain(body.status)
  })
})

describe('Tag 路由', () => {
  it('GET /api/v1/tag 应返回标签列表', async () => {
    const res = await app.request('/api/v1/tag')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.code).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('POST /api/v1/tag 未认证应返回 401', async () => {
    const res = await app.request('/api/v1/tag', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'test-tag' }),
    })
    expect(res.status).toBe(401)
  })

  it('DELETE /api/v1/tag/:id 未认证应返回 401', async () => {
    const res = await app.request('/api/v1/tag/some-id', {
      method: 'DELETE',
    })
    expect(res.status).toBe(401)
  })
})

describe('请求体大小限制', () => {
  it('超大 POST body 应返回 413', async () => {
    // 生成 2MB 的 payload
    const bigPayload = JSON.stringify({ data: 'x'.repeat(2 * 1024 * 1024) })
    const res = await app.request('/api/v1/tag', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': String(bigPayload.length),
      },
      body: bigPayload,
    })
    expect(res.status).toBe(413)
    const body = await res.json()
    expect(body.code).toBe(413)
  })

  it('上传接口不受 body 限制', async () => {
    const bigPayload = JSON.stringify({ data: 'x'.repeat(2 * 1024 * 1024) })
    const res = await app.request('/api/v1/media/upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': String(bigPayload.length),
      },
      body: bigPayload,
    })
    // 不应返回 413（body limit 豁免）
    // 可能返回其他错误（401、404 等）但不是 413
    expect(res.status).not.toBe(413)
  })
})

describe('OpenAPI 端点', () => {
  it('GET /api/openapi.json 应返回 OpenAPI spec', async () => {
    const res = await app.request('/api/openapi.json')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toHaveProperty('openapi')
    expect(body.info).toBeDefined()
  })
})

describe('Metrics 端点', () => {
  it('GET /metrics 应返回指标数据', async () => {
    const res = await app.request('/metrics')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.code).toBe(200)
    expect(body.data).toHaveProperty('uptime')
    expect(body.data).toHaveProperty('memory')
  })
})
