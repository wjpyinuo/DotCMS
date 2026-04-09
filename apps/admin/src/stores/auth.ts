import { defineStore } from 'pinia'
import api, { logout as apiLogout } from '@/api'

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
  user: AuthUser | null
  permissions: string[]
}

export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    user: null,
    permissions: JSON.parse(localStorage.getItem('permissions') || '[]'),
  }),

  getters: {
    isSuperAdmin: (state): boolean => state.permissions.includes('*'),
    hasPermission: (state) => (perm: string): boolean =>
      state.permissions.includes('*') || state.permissions.includes(perm),
    isLoggedIn: (state): boolean => !!state.user,
  },

  actions: {
    async login(username: string, password: string) {
      // 拦截器已解包 → res = { user }
      // Token 仅通过 httpOnly cookie 传输，前端不再接触 JWT
      const res = await api.post('/auth/login', { username, password })
      this.user = res.user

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
      // 纯 cookie 模式：httpOnly cookie 自动携带，无需 localStorage token
      try {
        const res = await api.get('/auth/me')
        this.user = res
        await this.fetchPermissions()
      } catch {
        this.user = null
        this.permissions = []
      }
    },

    // Pinia 3: 使用 $patch 函数语法重置状态
    async logout() {
      this.$patch({
        user: null,
        permissions: [],
      })
      localStorage.removeItem('permissions')
      // 清除 httpOnly cookie（服务端）
      await apiLogout()
    },
  },
})
