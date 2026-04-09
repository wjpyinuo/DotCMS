import axios, { type AxiosRequestConfig } from 'axios'

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
})

// ---- Token 管理 ----

function getAccessToken(): string | null {
  return localStorage.getItem('token')
}

function getRefreshToken(): string | null {
  return localStorage.getItem('refreshToken')
}

function saveTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem('token', accessToken)
  localStorage.setItem('refreshToken', refreshToken)
}

function clearTokens() {
  localStorage.removeItem('token')
  localStorage.removeItem('refreshToken')
}

// ---- 请求拦截器 ----

api.interceptors.request.use((config) => {
  const token = getAccessToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// ---- 响应拦截器 ----

let isRefreshing = false
let refreshSubscribers: Array<(token: string) => void> = []

function onTokenRefreshed(token: string) {
  refreshSubscribers.forEach(cb => cb(token))
  refreshSubscribers = []
}

function addRefreshSubscriber(): Promise<string> {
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

    // 401 → 尝试刷新 Token
    if (err.response?.status === 401 && !originalRequest._retry) {
      const refreshToken = getRefreshToken()

      if (refreshToken && !isRefreshing) {
        isRefreshing = true
        originalRequest._retry = true

        try {
          const res = await axios.post('/api/auth/refresh', { refreshToken })
          const { accessToken, refreshToken: newRefreshToken } = res.data.data || res.data
          saveTokens(accessToken, newRefreshToken)
          isRefreshing = false
          onTokenRefreshed(accessToken)

          // 重试原请求
          originalRequest.headers.Authorization = `Bearer ${accessToken}`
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
        const token = await addRefreshSubscriber()
        originalRequest.headers.Authorization = `Bearer ${token}`
        return api(originalRequest)
      }

      // 无 Refresh Token → 直接跳登录
      clearTokens()
      window.location.href = '/admin/login'
    }

    return Promise.reject(err)
  },
)

export { getAccessToken, getRefreshToken, saveTokens, clearTokens }
export default api
