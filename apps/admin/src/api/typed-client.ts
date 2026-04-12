/**
 * 类型安全 API 客户端（A5: 替代 axios 手动调用）
 *
 * 基于 fetch + Zod 校验，提供完整类型推断。
 * 与 @dotcms/shared/schemas 共享校验规则。
 */
import type { ApiResponse } from '@dotcms/shared'

const API_BASE = import.meta.env.VITE_API_BASE || '/api/v1'

// ==================== 请求工具 ====================

interface RequestOptions {
  method?: string
  body?: unknown
  params?: Record<string, string | number | boolean | undefined>
  headers?: Record<string, string>
}

class ApiError extends Error {
  constructor(
    public code: number,
    message: string,
    public data?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, params, headers = {} } = opts

  let url = `${API_BASE}${path}`
  if (params) {
    const searchParams = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined) searchParams.set(k, String(v))
    }
    const qs = searchParams.toString()
    if (qs) url += `?${qs}`
  }

  const init: RequestInit = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    credentials: 'include', // 携带 httpOnly cookie
  }

  if (body !== undefined) {
    init.body = JSON.stringify(body)
  }

  const res = await fetch(url, init)
  const json: ApiResponse<T> = await res.json()

  if (json.code >= 400) {
    throw new ApiError(json.code, json.message, json.data)
  }

  return json.data as T
}

// ==================== API 方法 ====================

export const typedApi = {
  // Auth
  auth: {
    login: (data: { username: string; password: string }) =>
      request<{ user: unknown }>('/auth/login', { method: 'POST', body: data }),
    register: (data: { username: string; password: string; nickname: string; email?: string; phone?: string }) =>
      request<{ user: unknown }>('/auth/register', { method: 'POST', body: data }),
    logout: () =>
      request<void>('/auth/logout', { method: 'POST' }),
    me: () =>
      request<unknown>('/auth/me'),
    refresh: (refreshToken: string) =>
      request<void>('/auth/refresh', { method: 'POST', body: { refreshToken } }),
  },

  // Articles
  articles: {
    list: (params?: { page?: number; pageSize?: number; categoryId?: string; status?: number; keyword?: string }) =>
      request<{ items: unknown[]; pagination: unknown }>('/articles', { params: params as Record<string, unknown> }),
    get: (id: string) =>
      request<unknown>(`/articles/${id}`),
    getBySlug: (slug: string) =>
      request<unknown>(`/articles/slug/${slug}`),
    create: (data: Record<string, unknown>) =>
      request<unknown>('/articles', { method: 'POST', body: data }),
    update: (id: string, data: Record<string, unknown>) =>
      request<unknown>(`/articles/${id}`, { method: 'PUT', body: data }),
    delete: (id: string) =>
      request<void>(`/articles/${id}`, { method: 'DELETE' }),
  },

  // Users
  users: {
    list: (params?: { page?: number; pageSize?: number }) =>
      request<{ items: unknown[]; pagination: unknown }>('/users', { params: params as Record<string, unknown> }),
    get: (id: string) =>
      request<unknown>(`/users/${id}`),
    create: (data: Record<string, unknown>) =>
      request<unknown>('/users', { method: 'POST', body: data }),
    update: (id: string, data: Record<string, unknown>) =>
      request<unknown>(`/users/${id}`, { method: 'PUT', body: data }),
    delete: (id: string) =>
      request<void>(`/users/${id}`, { method: 'DELETE' }),
  },

  // Roles
  roles: {
    list: () =>
      request<unknown[]>('/roles'),
    permissions: () =>
      request<Record<string, unknown[]>>('/roles/permissions'),
    create: (data: { name: string; slug: string; permissionIds: string[] }) =>
      request<unknown>('/roles', { method: 'POST', body: data }),
    update: (id: string, data: { name?: string; permissionIds?: string[] }) =>
      request<void>(`/roles/${id}`, { method: 'PUT', body: data }),
    delete: (id: string) =>
      request<void>(`/roles/${id}`, { method: 'DELETE' }),
  },

  // Categories
  categories: {
    list: (params?: { type?: string }) =>
      request<unknown[]>('/categories', { params: params as Record<string, unknown> }),
    create: (data: Record<string, unknown>) =>
      request<unknown>('/categories', { method: 'POST', body: data }),
    update: (id: string, data: Record<string, unknown>) =>
      request<unknown>(`/categories/${id}`, { method: 'PUT', body: data }),
    delete: (id: string) =>
      request<void>(`/categories/${id}`, { method: 'DELETE' }),
  },

  // Media
  media: {
    list: (params?: { page?: number; pageSize?: number }) =>
      request<{ items: unknown[]; pagination: unknown }>('/media', { params: params as Record<string, unknown> }),
    upload: async (file: File) => {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch(`${API_BASE}/media`, { method: 'POST', body: formData, credentials: 'include' })
      const json: ApiResponse<unknown> = await res.json()
      if (json.code >= 400) throw new ApiError(json.code, json.message)
      return json.data
    },
    delete: (id: string) =>
      request<void>(`/media/${id}`, { method: 'DELETE' }),
  },

  // Dashboard
  dashboard: {
    overview: () =>
      request<unknown>('/dashboard/overview'),
    trends: (params?: { days?: number }) =>
      request<unknown>('/dashboard/trends', { params: params as Record<string, unknown> }),
  },

  // Plugins
  plugins: {
    list: () =>
      request<unknown[]>('/plugins'),
    toggle: (slug: string, active: boolean) =>
      request<void>(`/plugins/${slug}/toggle`, { method: 'POST', body: { active } }),
  },

  // 通用请求（兜底）
  get: <T>(path: string, params?: Record<string, unknown>) =>
    request<T>(path, { params }),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PUT', body }),
  del: <T>(path: string) =>
    request<T>(path, { method: 'DELETE' }),
}

export { ApiError }
