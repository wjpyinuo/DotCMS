/**
 * Hono RPC Client — 端到端类型安全的 API 客户端
 *
 * 使用 AppType 从后端推导全部路由类型：
 *   - 路径、参数、返回类型全部编译期校验
 *   - 后端改接口 → 前端编译报错
 *   - 零运行时开销（直接 fetch）
 */
import { hc } from 'hono/client'
import type { AppType } from '@dotcms/api'

// ---- CSRF Token 管理 ----
let csrfToken: string | null = null
let csrfFetching: Promise<string> | null = null

async function fetchCsrfToken(): Promise<string> {
  if (csrfToken) return csrfToken
  if (csrfFetching) return csrfFetching

  csrfFetching = fetch('/api/csrf-token', { credentials: 'include' })
    .then(r => r.json())
    .then((data: Record<string, unknown>) => {
      csrfToken = (data.token as string) || ''
      csrfFetching = null
      return csrfToken
    })
    .catch(() => {
      csrfFetching = null
      return ''
    })

  return csrfFetching
}

function resetCsrfToken() { csrfToken = null }

// ---- 自动刷新 Token ----
let isRefreshing = false
let refreshQueue: Array<() => void> = []

function enqueueRefresh(): Promise<void> {
  return new Promise(resolve => { refreshQueue.push(resolve) })
}

function drainRefreshQueue() {
  refreshQueue.forEach(cb => cb())
  refreshQueue = []
}

// ---- RPC 客户端（带认证 + CSRF） ----
export const rpcApi = hc<AppType>('/api/v1', {
  fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = (init?.method || 'GET').toUpperCase()
    const headers: Record<string, string> = {
      ...(init?.headers as Record<string, string> || {}),
    }

    // 非 GET 请求附带 CSRF Token
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      const csrf = await fetchCsrfToken()
      if (csrf) headers['X-CSRF-Token'] = csrf
    }

    const doFetch = () =>
      fetch(input, {
        ...init,
        credentials: 'include',
        headers,
      })

    let res = await doFetch()

    // 403 → 刷新 CSRF 并重试一次
    if (res.status === 403) {
      resetCsrfToken()
      const csrf = await fetchCsrfToken()
      if (csrf) {
        headers['X-CSRF-Token'] = csrf
        res = await doFetch()
      }
    }

    // 401 → 尝试 refresh token
    if (res.status === 401) {
      if (!isRefreshing) {
        isRefreshing = true
        try {
          await fetch('/api/auth/refresh', {
            method: 'POST',
            credentials: 'include',
          })
          isRefreshing = false
          drainRefreshQueue()
          res = await doFetch()
        } catch {
          isRefreshing = false
          window.location.href = '/admin/login'
          return res
        }
      } else {
        await enqueueRefresh()
        res = await doFetch()
      }
    }

    return res
  },
})

export default rpcApi
