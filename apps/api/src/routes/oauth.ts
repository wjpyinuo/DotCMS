/**
 * OAuth 路由 — 完整实现微信/GitHub/Google 登录
 *
 * 流程:
 *   1. /providers → 返回已启用的 OAuth 提供商列表
 *   2. /:provider/url → 生成授权 URL（带 state 防 CSRF）
 *   3. /:provider/callback → 交换 code → 获取用户信息 → 注册/登录 → 设置 Cookie → 重定向
 *   4. /accounts → 查看已绑定的 OAuth 账号
 *   5. /:provider/unbind → 解绑 OAuth 账号
 */
import { prisma } from '@dotcms/db'
import { Hono } from 'hono'
import crypto from 'node:crypto'
import { authGuard, generateToken, trackRefreshToken } from '../middleware/auth'
import { setAuthCookies, generateDeviceFingerprint } from '../services/auth-cookies'
import { logger } from '../utils/logger'

// ===== State 存储（Redis 优先，内存降级） =====

const STATE_PREFIX = 'oauth:state:'
const STATE_TTL = 600 // 10 分钟

const memoryStates = new Map<string, { provider: string; expires: number }>()

async function getRedis() {
  try {
    const { getRedisClient } = await import('../services/cache')
    const redis = getRedisClient()
    if (redis && redis.status === 'ready') return redis
  } catch { /* no-op */ }
  return null
}

async function storeState(state: string, provider: string): Promise<void> {
  const redis = await getRedis()
  if (redis) {
    await redis.setex(`${STATE_PREFIX}${state}`, STATE_TTL, provider)
  } else {
    memoryStates.set(state, { provider, expires: Date.now() + STATE_TTL * 1000 })
  }
}

async function consumeState(state: string): Promise<string | null> {
  const redis = await getRedis()
  if (redis) {
    const key = `${STATE_PREFIX}${state}`
    const provider = await redis.get(key)
    if (provider) await redis.del(key)
    return provider
  }
  const entry = memoryStates.get(state)
  if (!entry) return null
  memoryStates.delete(state)
  if (Date.now() > entry.expires) return null
  return entry.provider
}

// ===== OAuth Provider 配置 =====

interface OAuthConfig {
  clientId: string
  clientSecret: string
  authorizeUrl: string
  tokenUrl: string
  userInfoUrl: string
  scope: string
  buildAuthorizeUrl: (params: { clientId: string; redirectUri: string; state: string; scope: string }) => string
  exchangeCode: (params: { code: string; clientId: string; clientSecret: string; redirectUri: string }) => Promise<{ accessToken: string }>
  fetchUserInfo: (accessToken: string) => Promise<OAuthUserInfo>
}

interface OAuthUserInfo {
  providerId: string
  nickname: string
  email: string
  avatar: string
}

function getProviderConfig(provider: string): OAuthConfig | null {
  switch (provider) {
    case 'github': return githubConfig()
    case 'google': return googleConfig()
    case 'wechat': return wechatConfig()
    default: return null
  }
}

function githubConfig(): OAuthConfig | null {
  const clientId = process.env.GITHUB_CLIENT_ID
  const clientSecret = process.env.GITHUB_CLIENT_SECRET
  if (!clientId || !clientSecret) return null
  return {
    clientId, clientSecret,
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    userInfoUrl: 'https://api.github.com/user',
    scope: 'user:email',
    buildAuthorizeUrl: ({ clientId, redirectUri, state, scope }) =>
      `https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}&scope=${scope}`,
    exchangeCode: async ({ code, clientId, clientSecret, redirectUri }) => {
      const res = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri }),
      })
      if (!res.ok) throw new Error(`GitHub token exchange failed: ${res.status}`)
      const data = await res.json() as unknown
      if (data.error) throw new Error(`GitHub OAuth error: ${data.error_description || data.error}`)
      return { accessToken: data.access_token }
    },
    fetchUserInfo: async (accessToken) => {
      const [userRes, emailRes] = await Promise.all([
        fetch('https://api.github.com/user', { headers: { Authorization: `Bearer ${accessToken}`, 'User-Agent': 'DotCMS' } }),
        fetch('https://api.github.com/user/emails', { headers: { Authorization: `Bearer ${accessToken}`, 'User-Agent': 'DotCMS' } }),
      ])
      if (!userRes.ok) throw new Error(`GitHub user info failed: ${userRes.status}`)
      const user = await userRes.json() as unknown
      let email = user.email || ''
      if (!email && emailRes.ok) {
        const emails = await emailRes.json() as unknown[]
        const primary = emails.find((e: Record<string, unknown>) => e.primary && e.verified)
        email = primary?.email || emails[0]?.email || ''
      }
      return {
        providerId: String(user.id),
        nickname: user.name || user.login,
        email,
        avatar: user.avatar_url || '',
      }
    },
  }
}

function googleConfig(): OAuthConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  if (!clientId || !clientSecret) return null
  return {
    clientId, clientSecret,
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    userInfoUrl: 'https://www.googleapis.com/oauth2/v2/userinfo',
    scope: 'openid email profile',
    buildAuthorizeUrl: ({ clientId, redirectUri, state, scope }) =>
      `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}&response_type=code&scope=${encodeURIComponent(scope)}`,
    exchangeCode: async ({ code, clientId, clientSecret, redirectUri }) => {
      const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
      })
      if (!res.ok) throw new Error(`Google token exchange failed: ${res.status}`)
      const data = await res.json() as unknown
      if (data.error) throw new Error(`Google OAuth error: ${data.error_description || data.error}`)
      return { accessToken: data.access_token }
    },
    fetchUserInfo: async (accessToken) => {
      const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error(`Google user info failed: ${res.status}`)
      const user = await res.json() as unknown
      return {
        providerId: String(user.id),
        nickname: user.name || user.given_name || '',
        email: user.email || '',
        avatar: user.picture || '',
      }
    },
  }
}

function wechatConfig(): OAuthConfig | null {
  const clientId = process.env.WECHAT_APP_ID
  const clientSecret = process.env.WECHAT_APP_SECRET
  if (!clientId || !clientSecret) return null
  return {
    clientId, clientSecret,
    authorizeUrl: 'https://open.weixin.qq.com/connect/qrconnect',
    tokenUrl: 'https://api.weixin.qq.com/sns/oauth2/access_token',
    userInfoUrl: 'https://api.weixin.qq.com/sns/userinfo',
    scope: 'snsapi_login',
    buildAuthorizeUrl: ({ clientId, redirectUri, state, scope }) =>
      `https://open.weixin.qq.com/connect/qrconnect?appid=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}&scope=${scope}&response_type=code#wechat_redirect`,
    exchangeCode: async ({ code, clientId, clientSecret }) => {
      const url = `https://api.weixin.qq.com/sns/oauth2/access_token?appid=${clientId}&secret=${clientSecret}&code=${code}&grant_type=authorization_code`
      const res = await fetch(url)
      if (!res.ok) throw new Error(`WeChat token exchange failed: ${res.status}`)
      const data = await res.json() as unknown
      if (data.errcode) throw new Error(`WeChat OAuth error: ${data.errmsg || data.errcode}`)
      return { accessToken: data.access_token }
    },
    fetchUserInfo: async (accessToken) => {
      // 微信需要 openid + access_token 一起请求
      // 这里从 accessToken 解析（实际存储在 exchangeCode 阶段）
      // 简化处理：微信 access_token 格式为 "ACCESS_TOKEN", openid 需要从之前的响应获取
      // 在 callback 中我们会传递完整的上下文
      throw new Error('WeChat userInfo requires openid — handled in callback directly')
    },
  }
}

// ===== 查找或创建用户 =====

async function findOrCreateOAuthUser(info: OAuthUserInfo, provider: string) {
  // 1. 查找已存在的 OAuth 绑定
  const existingAccount = await prisma.oAuthAccount.findUnique({
    where: { provider_providerId: { provider, providerId: info.providerId } },
    include: { user: true },
  })

  if (existingAccount) {
    // 更新头像和昵称
    await prisma.user.update({
      where: { id: existingAccount.userId },
      data: {
        ...(info.avatar && { avatar: info.avatar }),
        ...(info.nickname && { nickname: info.nickname }),
      },
    })
    return existingAccount.user
  }

  // 2. 查找同邮箱用户（邮箱绑定）
  if (info.email) {
    const emailUser = await prisma.user.findUnique({ where: { email: info.email } })
    if (emailUser) {
      await prisma.oAuthAccount.create({
        data: { userId: emailUser.id, provider, providerId: info.providerId, providerData: JSON.stringify({ nickname: info.nickname, avatar: info.avatar }) },
      })
      return emailUser
    }
  }

  // 3. 创建新用户
  const defaultRole = await prisma.role.findUnique({ where: { slug: 'member' } })
    || await prisma.role.create({ data: { name: '普通会员', slug: 'member' } })

  const username = `${provider}_${info.providerId}`.slice(0, 50)
  const user = await prisma.user.create({
    data: {
      username,
      password: '', // OAuth 用户无密码
      nickname: info.nickname || username,
      email: info.email || '',
      avatar: info.avatar || '',
      roleId: defaultRole.id,
      oauthAccounts: {
        create: { provider, providerId: info.providerId, providerData: JSON.stringify({ nickname: info.nickname, avatar: info.avatar }) },
      },
    },
  })

  logger.info(`[OAuth] 新用户注册: ${provider}/${info.providerId} → ${user.username}`)
  return user
}

// ===== 路由 =====

export const oauthRoutes = new Hono()
  // 已启用的提供商列表
  .get('/providers', async (c) => {
    const providers = [
      { key: 'wechat', name: '微信', enabled: !!process.env.WECHAT_APP_ID && !!process.env.WECHAT_APP_SECRET },
      { key: 'github', name: 'GitHub', enabled: !!process.env.GITHUB_CLIENT_ID && !!process.env.GITHUB_CLIENT_SECRET },
      { key: 'google', name: 'Google', enabled: !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET },
    ].filter(p => p.enabled)
    return c.json({ code: 200, data: providers })
  })

  // 获取授权 URL
  .get('/:provider/url', async (c) => {
    const provider = c.req.param('provider')
    const config = getProviderConfig(provider)
    if (!config) return c.json({ code: 400, message: `未配置 ${provider} OAuth` }, 400)

    const state = crypto.randomUUID().replace(/-/g, '')
    await storeState(state, provider)

    const redirectUri = `${process.env.SITE_URL || 'http://localhost:3000'}/api/v1/oauth/${provider}/callback`
    const url = config.buildAuthorizeUrl({
      clientId: config.clientId,
      redirectUri,
      state,
      scope: config.scope,
    })

    return c.json({ code: 200, data: { url, state } })
  })

  // OAuth 回调 — 完整实现
  .get('/:provider/callback', async (c) => {
    const provider = c.req.param('provider')
    const code = c.req.query('code')
    const state = c.req.query('state')
    const error = c.req.query('error')
    const siteUrl = process.env.SITE_URL || 'http://localhost:3001'

    // 1. 检查授权错误
    if (error) {
      logger.warn(`[OAuth] ${provider} 授权被拒绝: ${error}`)
      return c.redirect(`${siteUrl}/login?error=oauth_denied`)
    }
    if (!code || !state) {
      return c.redirect(`${siteUrl}/login?error=oauth_missing_params`)
    }

    // 2. 验证 state
    const storedProvider = await consumeState(state)
    if (!storedProvider || storedProvider !== provider) {
      logger.warn(`[OAuth] ${provider} state 验证失败`)
      return c.redirect(`${siteUrl}/login?error=oauth_state_invalid`)
    }

    // 3. 获取 provider 配置
    const config = getProviderConfig(provider)
    if (!config) {
      return c.redirect(`${siteUrl}/login?error=oauth_not_configured`)
    }

    try {
      // 4. 交换 code 获取 access_token
      const redirectUri = `${process.env.SITE_URL || 'http://localhost:3000'}/api/v1/oauth/${provider}/callback`
      const tokenResult = await config.exchangeCode({
        code,
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        redirectUri,
      })

      // 5. 获取用户信息
      let userInfo: OAuthUserInfo

      if (provider === 'wechat') {
        // 微信特殊处理：token 响应直接包含 openid
        // 重新请求一次以获取完整信息
        const tokenUrl = `https://api.weixin.qq.com/sns/oauth2/access_token?appid=${config.clientId}&secret=${config.clientSecret}&code=${code}&grant_type=authorization_code`
        const tokenRes = await fetch(tokenUrl)
        const tokenData = await tokenRes.json() as unknown
        if (tokenData.errcode) throw new Error(`WeChat error: ${tokenData.errmsg}`)

        const userInfoUrl = `https://api.weixin.qq.com/sns/userinfo?access_token=${tokenData.access_token}&openid=${tokenData.openid}&lang=zh_CN`
        const userRes = await fetch(userInfoUrl)
        const userData = await userRes.json() as unknown
        if (userData.errcode) throw new Error(`WeChat userInfo error: ${userData.errmsg}`)

        userInfo = {
          providerId: userData.openid,
          nickname: userData.nickname || '',
          email: '',
          avatar: userData.headimgurl || '',
        }
      } else {
        userInfo = await config.fetchUserInfo(tokenResult.accessToken)
      }

      // 6. 查找或创建用户
      const user = await findOrCreateOAuthUser(userInfo, provider)

      // 7. 检查用户状态
      if (user.status !== 1) {
        return c.redirect(`${siteUrl}/login?error=account_disabled`)
      }

      // 8. 签发 Token
      const deviceFingerprint = generateDeviceFingerprint(c, process.env.JWT_SECRET || '')
      const { accessToken, refreshToken, refreshJti, refreshTtl } = generateToken(
        { id: user.id, username: user.username, roleId: user.roleId },
        deviceFingerprint,
      )
      await trackRefreshToken(refreshJti, user.id, refreshTtl, deviceFingerprint)

      // 9. 设置 Cookie 并重定向
      setAuthCookies(c, accessToken, refreshToken)
      logger.info(`[OAuth] ${provider} 登录成功: ${user.username} (${user.id})`)

      return c.redirect(`${siteUrl}/login?oauth=success`)
    } catch (err: unknown) {
      logger.error(`[OAuth] ${provider} callback 异常:`, (err as Error).message)
      return c.redirect(`${siteUrl}/login?error=oauth_failed`)
    }
  })

  // 查看已绑定的 OAuth 账号
  .get('/accounts', authGuard, async (c) => {
    const user = c.get('user')
    const accounts = await prisma.oAuthAccount.findMany({
      where: { userId: user.id },
      select: { id: true, provider: true, providerId: true, createdAt: true },
    })
    return c.json({ code: 200, data: accounts })
  })

  // 解绑 OAuth 账号
  .delete('/:provider/unbind', authGuard, async (c) => {
    const user = c.get('user')
    const provider = c.req.param('provider')

    // 检查是否还有密码（OAuth-only 用户不能解绑最后一个绑定）
    const fullUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { password: true, oauthAccounts: { select: { id: true } } },
    })

    if (fullUser && (!fullUser.password || fullUser.password === '')) {
      if (fullUser.oauthAccounts.length <= 1) {
        return c.json({ code: 400, message: '无法解绑：当前账号仅剩此 OAuth 绑定，解绑后将无法登录。请先设置密码。' }, 400)
      }
    }

    await prisma.oAuthAccount.deleteMany({ where: { userId: user.id, provider } })
    return c.json({ code: 200, message: '已解绑' })
  })
