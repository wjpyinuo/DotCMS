/**
 * Admin API 客户端
 *
 * 渐进迁移策略:
 *   - 默认导出保留 axios 客户端（向后兼容现有代码）
 *   - `rpcApi` 导出：Hono RPC 类型安全客户端（推荐新代码使用）
 *   - `typedApi` 导出：fetch 封装（过渡方案）
 *
 * 安全增强：
 *   - withCredentials 自动携带 httpOnly cookie
 *   - CSRF Token 自动获取与附带
 */
import axios from 'axios'
export { typedApi } from './typed-client'
export { rpcApi } from './rpc-client'

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
  withCredentials: true,
})

// ==================== CSRF Token 管理 ====================

let csrfToken: string | null = null
let csrfFetching: Promise<string> | null = null

async function getCsrfToken(): Promise<string> {
  if (csrfToken) return csrfToken
  if (csrfFetching) return csrfFetching

  csrfFetching = api
    .get('/csrf-token')
    .then((res) => {
      csrfToken = (res as { token?: string }).token || ''
      csrfFetching = null
      return csrfToken
    })
    .catch(() => {
      csrfFetching = null
      return ''
    })

  return csrfFetching
}

function resetCsrfToken() {
  csrfToken = null
}

// ==================== 请求拦截器 ====================

api.interceptors.request.use(async (config) => {
  const method = (config.method || '').toUpperCase()
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = await getCsrfToken()
    if (csrf) config.headers['X-CSRF-Token'] = csrf
  }
  return config
})

// ==================== 响应拦截器 ====================

let isRefreshing = false
let refreshSubscribers: Array<() => void> = []

function onTokenRefreshed() {
  refreshSubscribers.forEach((cb) => cb())
  refreshSubscribers = []
}

function addRefreshSubscriber(): Promise<void> {
  return new Promise((resolve) => {
    refreshSubscribers.push(resolve)
  })
}

api.interceptors.response.use(
  (res) => {
    const body = res.data
    if (body && typeof body === 'object' && 'code' in body) {
      if (body.code >= 200 && body.code < 300) return body.data ?? body
      const err = Object.assign(new Error(body.message || 'Request failed'), { code: body.code, response: res })
      return Promise.reject(err)
    }
    return body
  },
  async (err) => {
    const config = err.config
    if (!config) return Promise.reject(err)

    if (err.response?.status === 403 && !config._csrfRetried) {
      config._csrfRetried = true
      resetCsrfToken()
      const csrf = await getCsrfToken()
      if (csrf) {
        config.headers['X-CSRF-Token'] = csrf
        return api(config)
      }
    }

    if (err.response?.status === 401 && !config._retry) {
      config._retry = true
      if (!isRefreshing) {
        isRefreshing = true
        try {
          await axios.post('/api/auth/refresh', {}, { withCredentials: true })
          isRefreshing = false
          onTokenRefreshed()
          return api(config)
        } catch {
          isRefreshing = false
          window.location.href = '/admin/login'
          return Promise.reject(err)
        }
      }
      await addRefreshSubscriber()
      return api(config)
    }

    return Promise.reject(err)
  },
)

// ==================== 登出 ====================

export async function logout() {
  try {
    await api.post('/auth/logout')
  } catch {
    /* ignore */
  }
  window.location.href = '/admin/login'
}

export default api
