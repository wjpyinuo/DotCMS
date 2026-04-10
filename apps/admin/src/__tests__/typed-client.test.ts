import { describe, it, expect, vi, beforeEach } from 'vitest'
import { typedApi, ApiError } from '../api/typed-client'

// Mock fetch
const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

beforeEach(() => {
  mockFetch.mockReset()
})

describe('typed-client', () => {
  it('应正确发送 GET 请求', async () => {
    mockFetch.mockResolvedValueOnce({
      json: async () => ({ code: 200, data: { items: [], pagination: {} } }),
    })

    const result = await typedApi.articles.list({ page: 1 })

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/articles?page=1'),
      expect.objectContaining({ method: 'GET', credentials: 'include' }),
    )
    expect(result).toEqual({ items: [], pagination: {} })
  })

  it('应正确发送 POST 请求', async () => {
    mockFetch.mockResolvedValueOnce({
      json: async () => ({ code: 200, data: { id: '123' } }),
    })

    await typedApi.auth.login({ username: 'admin', password: '123456' })

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/auth/login'),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ username: 'admin', password: '123456' }),
      }),
    )
  })

  it('应正确处理 API 错误', async () => {
    mockFetch.mockResolvedValueOnce({
      json: async () => ({ code: 401, message: '未授权' }),
    })

    await expect(typedApi.auth.me()).rejects.toThrow(ApiError)
    await expect(typedApi.auth.me()).rejects.toThrow('未授权')
  })

  it('应正确发送 DELETE 请求', async () => {
    mockFetch.mockResolvedValueOnce({
      json: async () => ({ code: 200, data: null }),
    })

    await typedApi.articles.delete('abc-123')

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/articles/abc-123'),
      expect.objectContaining({ method: 'DELETE' }),
    )
  })

  it('应正确发送 PUT 请求', async () => {
    mockFetch.mockResolvedValueOnce({
      json: async () => ({ code: 200, data: { id: '123' } }),
    })

    await typedApi.roles.update('role-1', { name: '新角色' })

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/roles/role-1'),
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ name: '新角色' }),
      }),
    )
  })

  it('参数过滤 undefined 值', async () => {
    mockFetch.mockResolvedValueOnce({
      json: async () => ({ code: 200, data: { items: [], pagination: {} } }),
    })

    await typedApi.articles.list({ page: 1, keyword: undefined })

    const calledUrl = mockFetch.mock.calls[0][0]
    expect(calledUrl).toContain('page=1')
    expect(calledUrl).not.toContain('keyword')
  })
})
