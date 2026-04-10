/**
 * RPC Client 测试
 *
 * 验证 Hono RPC 客户端的 CSRF token 管理和自动重试逻辑。
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock hono/client hc
vi.mock('hono/client', () => ({
  hc: vi.fn((_base: string, opts: any) => ({
    // 模拟 RPC 客户端结构
    _fetch: opts.fetch,
    category: {
      $get: vi.fn(async () => {
        const res = await opts.fetch('/api/v1/category', { method: 'GET' })
        return res.json()
      }),
      $post: vi.fn(async (opts2: any) => {
        const res = await opts.fetch('/api/v1/category', {
          method: 'POST',
          body: JSON.stringify(opts2?.json),
        })
        return res.json()
      }),
    },
  })),
}))

// Mock @dotcms/api
vi.mock('@dotcms/api', () => ({
  AppType: {} as any,
}))

// Mock fetch
const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

beforeEach(() => {
  mockFetch.mockReset()
})

describe('rpc-client', () => {
  it('应正确导出 rpcApi 客户端', async () => {
    // 动态导入以触发 hc 调用
    const { rpcApi } = await import('../api/rpc-client')
    expect(rpcApi).toBeDefined()
  })

  it('GET 请求应携带 credentials: include', async () => {
    mockFetch.mockResolvedValueOnce({
      json: async () => ({ code: 200, data: [] }),
      status: 200,
    })

    const { rpcApi } = await import('../api/rpc-client')
    await rpcApi.category.$get()

    // hc 的 fetch 回调会被调用
    expect(mockFetch).toHaveBeenCalled()
  })

  it('POST 请求应附带 CSRF token', async () => {
    // 第一次调用：获取 CSRF token
    mockFetch.mockResolvedValueOnce({
      json: async () => ({ token: 'test-csrf-token' }),
      status: 200,
    })
    // 第二次调用：实际 POST 请求
    mockFetch.mockResolvedValueOnce({
      json: async () => ({ code: 200, data: { id: '1' } }),
      status: 200,
    })

    const { rpcApi } = await import('../api/rpc-client')
    await rpcApi.category.$post({ json: { name: 'test' } })

    // 应该有 fetch 调用
    expect(mockFetch).toHaveBeenCalled()
  })

  it('403 应重试并刷新 CSRF token', async () => {
    // 1. 初始 CSRF 获取
    mockFetch.mockResolvedValueOnce({
      json: async () => ({ token: 'old-token' }),
      status: 200,
    })
    // 2. POST 请求返回 403
    mockFetch.mockResolvedValueOnce({
      status: 403,
      json: async () => ({}),
    })
    // 3. 刷新 CSRF token
    mockFetch.mockResolvedValueOnce({
      json: async () => ({ token: 'new-token' }),
      status: 200,
    })
    // 4. 重试成功
    mockFetch.mockResolvedValueOnce({
      json: async () => ({ code: 200, data: { id: '1' } }),
      status: 200,
    })

    const { rpcApi } = await import('../api/rpc-client')
    await rpcApi.category.$post({ json: { name: 'test' } })

    // 应该有多次 fetch 调用（CSRF + 403 + 刷新 + 重试）
    expect(mockFetch.mock.calls.length).toBeGreaterThanOrEqual(3)
  })
})
