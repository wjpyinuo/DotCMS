/**
 * Admin API 客户端
 *
 * 安全增强：
 *   - 启用 withCredentials 自动携带 httpOnly cookie
 *   - Token 刷新走 cookie 通道（无需 localStorage 存 refreshToken）
 *   - localStorage 仅作向后兼容降级
 *   - 统一错误处理 + 业务错误解包
 */
import axios, { type AxiosRequestConfig } from 'axios'

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
  withCredentials: true,  // 自动携带 httpOnly cookie
})

// ---- Token 管理（localStorage 降级） ----

function getAccessToken(): string | null {
  return localStorage.getItem('token')
}

function saveTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem('token', accessToken)
  // refreshToken 不再存 localStorage（走 cookie）
}

function clearTokens() {
  localStorage.removeItem('token')
}

// ---- 请求拦截器 ----

api.interceptors.request.use((config) => {
  // 如果有 localStorage token 则附加（向后兼容）
  // cookie 模式下由浏览器自动携带，不需要 header
  const token = getAccessToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// ---- 响应拦截器 ----

let isRefreshing = false
let refreshSubscribers: Array<() => void> = []

function onTokenRefreshed() {
  refreshSubscribers.forEach(cb => cb())
  refreshSubscribers = []
}

function addRefreshSubscriber(): Promise<void> {
  return new Promise(resolve => {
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
    const originalRequest = err.config

    // 401 → 尝试刷新 Token（cookie 模式自动携带 refreshToken）
    if (err.response?.status === 401 && !originalRequest._retry) {
      if (!isRefreshing) {
        isRefreshing = true
        originalRequest._retry = true

        try {
          // cookie 模式：POST /api/auth/refresh 不需要 body
          // 服务端自动从 cookie 读取 refresh_token
          await axios.post('/api/auth/refresh', {}, { withCredentials: true })
          isRefreshing = false
          onTokenRefreshed()

          // 重试原请求（新 token 已通过 cookie 设置）
          return api(originalRequest)
        } catch {
          isRefreshing = false
          clearTokens()
          window.location.href = '/admin/login'
          return Promise.reject(err)
        }
      }

      if (isRefreshing) {
        // 等待刷新完成
        await addRefreshSubscriber()
        return api(originalRequest)
      }

      // 跳转登录
      clearTokens()
      window.location.href = '/admin/login'
    }

    return Promise.reject(err)
  },
)

/**
 * 退出登录
 */
export async function logout() {
  try {
    await api.post('/auth/logout')
  } catch { /* 忽略错误 */ }
  clearTokens()
  window.location.href = '/admin/login'
}

export { getAccessToken, saveTokens, clearTokens }

// ---- CSRF Token 拦截器 ----
let csrfToken: string | null = null
let csrfFetching: Promise<string> | null = null

async function getCsrfToken(): Promise<string> {
  if (csrfToken) return csrfToken
  if (csrfFetching) return csrfFetching

  csrfFetching = api.get('/csrf-token').then(res => {
    csrfToken = res.data?.token || res.token || ''
    csrfFetching = null
    return csrfToken
  }).catch(() => {
    csrfFetching = null
    return ''
  })

  return csrfFetching
}

// 请求拦截器：非 GET 请求自动携带 CSRF Token
instance.interceptors.request.use(async (config) => {
  const method = (config.method || '').toUpperCase()
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const token = await getCsrfToken()
    if (token) {
      config.headers['X-CSRF-Token'] = token
    }
  }
  return config
})

// 响应拦截器：403 CSRF 错误时刷新 token 重试
instance.interceptors.response.use(
  (res) => res,
  async (error) => {
    const config = error.config
    if (error.response?.status === 403 && !config._csrfRetried) {
      config._csrfRetried = true
      csrfToken = null
      const token = await getCsrfToken()
      if (token) {
        config.headers['X-CSRF-Token'] = token
        return instance(config)
      }
    }
    return Promise.reject(error)
  },
)

export default api
