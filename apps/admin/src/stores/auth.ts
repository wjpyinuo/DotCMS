import { defineStore } from 'pinia'
import api, { saveTokens, clearTokens } from '@/api'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: localStorage.getItem('token') || '',
    user: null as any,
    permissions: JSON.parse(localStorage.getItem('permissions') || '[]') as string[],
  }),
  getters: {
    isSuperAdmin: (state) => state.permissions.includes('*'),
    hasPermission: (state) => (perm: string) =>
      state.permissions.includes('*') || state.permissions.includes(perm),
  },
  actions: {
    async login(username: string, password: string) {
      // 拦截器已解包 → res = { accessToken, refreshToken, user }
      const res = await api.post('/auth/login', { username, password })
      this.token = res.accessToken
      this.user = res.user
      saveTokens(res.accessToken, res.refreshToken)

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
      if (!this.token) return
      const res = await api.get('/auth/me')
      this.user = res
      await this.fetchPermissions()
    },
    logout() {
      this.token = ''
      this.user = null
      this.permissions = []
      clearTokens()
      localStorage.removeItem('permissions')
    },
  },
})
