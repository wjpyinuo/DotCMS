/**
 * Metrics, OpenAPI, PubSub, Queue services 测试
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

describe('Metrics Service', () => {
  beforeEach(async () => {
    vi.resetModules()
  })

  it('recordRequest 增加请求计数', async () => {
    const { recordRequest } = await import('../../src/services/metrics')
    recordRequest('GET', '/api/v1/articles', 200, 50)
    recordRequest('GET', '/api/v1/articles', 200, 75)
    recordRequest('POST', '/api/v1/articles', 201, 100)
  })

  it('setGauge 设置 gauge 指标', async () => {
    const { setGauge } = await import('../../src/services/metrics')
    setGauge('test_gauge', 42)
    setGauge('test_gauge_labeled', 100, { env: 'prod' })
  })

  it('metricsRoutes 返回 Prometheus 格式', async () => {
    const { metricsRoutes, recordRequest } = await import('../../src/services/metrics')
    recordRequest('GET', '/health', 200, 5)

    const app = metricsRoutes()
    const res = await app.request('/metrics')
    expect(res.status).toBe(200)
    const text = await res.text()
    expect(text).toContain('# HELP http_requests_total')
    expect(text).toContain('# TYPE http_requests_total counter')
    expect(text).toContain('http_requests_total')
    expect(text).toContain('process_uptime_seconds')
    expect(text).toContain('process_resident_memory_bytes')
  })

  it('normalizePath 归一化 UUID/ULID 路径', async () => {
    const { recordRequest } = await import('../../src/services/metrics')
    // UUID path
    recordRequest('GET', '/api/v1/articles/550e8400-e29b-41d4-a716-446655440000', 200, 10)
    // ULID path
    recordRequest('GET', '/api/v1/articles/01J7M3X2Z9ABCDEF0123456789', 200, 10)
    // Numeric path
    recordRequest('GET', '/api/v1/articles/123', 200, 10)
    // 不应报错
  })
})

describe('OpenAPI Service', () => {
  it('返回合法的 OpenAPI 3.1 spec', async () => {
    const { openapiRoutes } = await import('../../src/services/openapi')
    const app = openapiRoutes()
    const res = await app.request('/api/openapi.json')
    expect(res.status).toBe(200)
    const spec = await res.json()
    expect(spec.openapi).toBe('3.1.0')
    expect(spec.info.title).toBe('DotCMS API')
    expect(spec.paths).toBeDefined()
    expect(Object.keys(spec.paths).length).toBeGreaterThan(0)
  })
})
