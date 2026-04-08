import { defineStore } from 'pinia'
import api, { saveTokens, clearTokens } from '@/api'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: localStorage.getItem('token') || '',
    user: null as any,
  }),
  actions: {
    async login(username: string, password: string) {
      // 拦截器已解包 → res = body.data = { accessToken, refreshToken, user }
      const res = await api.post('/auth/login', { username, password })
      this.token = res.accessToken
      this.user = res.user
      saveTokens(res.accessToken, res.refreshToken)
    },
    async fetchUser() {
      if (!this.token) return
      const res = await api.get('/auth/me')
      this.user = res
    },
    logout() {
      this.token = ''
      this.user = null
      clearTokens()
    },
  },
})
