import { defineStore } from 'pinia'
import api, { saveTokens, clearTokens, logout as apiLogout } from '@/api'

// ---- Pinia 3: 类型定义 ----
interface AuthUser {
  id: string
  username: string
  nickname: string
  avatar?: string
  roleId?: string
  email?: string
  status: number
}

interface AuthState {
  token: string
  user: AuthUser | null
  permissions: string[]
}

export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    token: localStorage.getItem('token') || '',
    user: null,
    permissions: JSON.parse(localStorage.getItem('permissions') || '[]'),
  }),

  getters: {
    isSuperAdmin: (state): boolean => state.permissions.includes('*'),
    hasPermission: (state) => (perm: string): boolean =>
      state.permissions.includes('*') || state.permissions.includes(perm),
    isLoggedIn: (state): boolean => !!state.token,
  },

  actions: {
    async login(username: string, password: string) {
      // 拦截器已解包 → res = { accessToken, refreshToken, user }
      const res = await api.post('/auth/login', { username, password })
      this.token = res.accessToken
      this.user = res.user
      // Token 已通过 httpOnly cookie 设置，localStorage 仅作 UI 状态标记
      saveTokens(res.accessToken, '')

      // 获取角色权限
      await this.fetchPermissions()
    },

    async fetchPermissions() {
      try {
        if (!this.user?.roleId) return
        const role = await api.get(`/roles/${this.user.roleId}`)
        this.permissions = JSON.parse(role.permissions || '[]')
        localStorage.setItem('permissions', JSON.stringify(this.permissions))
      } catch {
        this.permissions = []
      }
    },

    async fetchUser() {
      // cookie 模式下不需要 token 检查，直接请求
      try {
        const res = await api.get('/auth/me')
        this.user = res
        this.token = 'cookie'  // 标记已登录（cookie 模式）
        await this.fetchPermissions()
      } catch {
        this.token = ''
        this.user = null
      }
    },

    // Pinia 3: 使用 $patch 函数语法重置状态
    async logout() {
      this.$patch({
        token: '',
        user: null,
        permissions: [],
      })
      clearTokens()
      localStorage.removeItem('permissions')
      // 清除 httpOnly cookie
      await apiLogout()
    },
  },
})
