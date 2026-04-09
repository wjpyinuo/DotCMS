import { Hono } from 'hono'
import { authGuard } from '../middleware/auth'

export const oauthRoutes = new Hono()
  .get('/providers', async (c) => {
    const providers = [
      { key: 'wechat', name: '微信', enabled: !!process.env.WECHAT_APP_ID },
      { key: 'github', name: 'GitHub', enabled: !!process.env.GITHUB_CLIENT_ID },
      { key: 'google', name: 'Google', enabled: !!process.env.GOOGLE_CLIENT_ID },
    ].filter(p => p.enabled)
    return c.json({ code: 200, data: providers })
  })
  .get('/:provider/url', async (c) => {
    const provider = c.req.param('provider')
    const redirectUri = `${process.env.SITE_URL || 'http://localhost:3000'}/api/oauth/${provider}/callback`
    const state = Math.random().toString(36).slice(2)

    const urls: Record<string, string> = {
      wechat: `https://open.weixin.qq.com/connect/qrconnect?appid=${process.env.WECHAT_APP_ID}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}&scope=snsapi_login`,
      github: `https://github.com/login/oauth/authorize?client_id=${process.env.GITHUB_CLIENT_ID}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}`,
      google: `https://accounts.google.com/o/oauth2/v2/auth?client_id=${process.env.GOOGLE_CLIENT_ID}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}&response_type=code&scope=openid%20email%20profile`,
    }
    return c.json({ code: 200, data: { url: urls[provider] || '', state } })
  })
  .get('/:provider/callback', async (c) => {
    // OAuth callback — 生产环境需完整实现
    return c.json({ code: 200, message: 'OAuth 回调处理中' })
  })
  .get('/accounts', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    const accounts = await prisma.oauthAccount.findMany({ where: { userId: user.id } })
    return c.json({ code: 200, data: accounts })
  })
  .delete('/:provider/unbind', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    await prisma.oauthAccount.deleteMany({ where: { userId: user.id, provider: c.req.param('provider') } })
    return c.json({ code: 200, message: '已解绑' })
  })
