/**
 * Admin API 客户端
 *
 * 安全增强：
 *   - 启用 withCredentials 自动携带 httpOnly cookie
 *   - Token 刷新走 cookie 通道（无需 localStorage 存 refreshToken）
 *   - localStorage 仅作向后兼容降级
 *   - 统一错误处理 + 业务错误解包
 *   - CSRF Token 自动获取与附带
 */
import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
  withCredentials: true, // 自动携带 httpOnly cookie
})

// ==================== Token 管理 ====================

function getAccessToken(): string | null {
  return localStorage.getItem('token')
}

export function saveTokens(accessToken: string, _refreshToken: string) {
  localStorage.setItem('token', accessToken)
}

export function clearTokens() {
  localStorage.removeItem('token')
}

// ==================== CSRF Token 管理 ====================

let csrfToken: string | null = null
let csrfFetching: Promise<string> | null = null

async function getCsrfToken(): Promise<string> {
  if (csrfToken) return csrfToken
  if (csrfFetching) return csrfFetching

  csrfFetching = api
    .get('/csrf-token')
    .then((res) => {
      // 拦截器已解包 → res 就是 { token }
      csrfToken = (res as any).token || ''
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
  // 1. Authorization header（localStorage 向后兼容）
  const token = getAccessToken()
  if (token) config.headers.Authorization = `Bearer ${token}`

  // 2. CSRF Token — 非安全方法自动附带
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
    // 统一解包：返回 { code, message, data } 中的 data
    const body = res.data
    if (body && typeof body === 'object' && 'code' in body) {
      if (body.code >= 200 && body.code < 300) {
        return body.data ?? body
      }
      // 业务错误（如 code: 400）
      const err = new Error(body.message || '请求失败') as any
      err.code = body.code
      err.response = res
      return Promise.reject(err)
    }
    return body
  },
  async (err) => {
    const config = err.config
    if (!config) return Promise.reject(err)

    // ---- 403 CSRF 失败 → 刷新 token 重试一次 ----
    if (err.response?.status === 403 && !config._csrfRetried) {
      config._csrfRetried = true
      resetCsrfToken()
      const csrf = await getCsrfToken()
      if (csrf) {
        config.headers['X-CSRF-Token'] = csrf
        return api(config)
      }
    }

    // ---- 401 Token 过期 → 尝试刷新 ----
    if (err.response?.status === 401 && !config._retry) {
      config._retry = true

      if (!isRefreshing) {
        isRefreshing = true
        try {
          // cookie 模式：refresh token 自动携带
          await axios.post('/api/auth/refresh', {}, { withCredentials: true })
          isRefreshing = false
          onTokenRefreshed()
          return api(config)
        } catch {
          isRefreshing = false
          clearTokens()
          window.location.href = '/admin/login'
          return Promise.reject(err)
        }
      }

      // 正在刷新 → 等待完成后重试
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
    /* 忽略错误 */
  }
  clearTokens()
  window.location.href = '/admin/login'
}

export default api
