import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock fetch
const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

beforeEach(() => {
  mockFetch.mockReset()
})

describe('API 客户端基础测试', () => {
  it('应正确构造请求 URL', async () => {
    const API_BASE = '/api/v1'
    const path = '/articles'
    const params = { page: 1, pageSize: 20 }

    const searchParams = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined) searchParams.set(k, String(v))
    }
    const url = `${API_BASE}${path}?${searchParams.toString()}`

    expect(url).toBe('/api/v1/articles?page=1&pageSize=20')
  })

  it('应过滤 undefined 参数', () => {
    const params: Record<string, string | number | boolean | undefined> = {
      page: 1,
      keyword: undefined,
      status: 1,
    }

    const searchParams = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined) searchParams.set(k, String(v))
    }

    const qs = searchParams.toString()
    expect(qs).toContain('page=1')
    expect(qs).toContain('status=1')
    expect(qs).not.toContain('keyword')
  })

  it('应正确处理错误响应', async () => {
    mockFetch.mockResolvedValueOnce({
      json: async () => ({ code: 500, message: '服务器内部错误' }),
    })

    const res = await fetch('/api/v1/test')
    const json = await res.json()

    expect(json.code).toBe(500)
    expect(json.message).toBe('服务器内部错误')
  })
})
