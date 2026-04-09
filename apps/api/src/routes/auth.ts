/**
 * 认证路由
 *
 * 安全增强：
 *   - 登录/注册同时设置 httpOnly cookie + 返回 token body
 *   - 新增 /logout 端点清除 cookie
 *   - 支持 cookie 模式的 refresh（无需 body 中传递 refreshToken）
 */
import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import { loginSchema, registerSchema } from '@dotcms/shared/schemas'
import { authGuard, generateToken, setAuthCookies, clearAuthCookies } from '../middleware/auth'
import { strictRateLimiter } from '../middleware/rate-limit'
import { AppError } from '../utils/errors'
import { prisma } from '@dotcms/db'
import type { ApiResponse, LoginResponse } from '@dotcms/shared'

function getSecret(): string {
  const s = process.env.JWT_SECRET
  if (!s) throw new Error('JWT_SECRET 未设置')
  return s
}

function getCookie(c: any, name: string): string | null {
  const cookieHeader = c.req.header('Cookie')
  if (!cookieHeader) return null
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : null
}

export const authRoutes = new Hono()
  .post('/login', strictRateLimiter(), zValidator('json', loginSchema), async (c) => {
    const { username, password } = c.req.valid('json')

    const user = await prisma.user.findUnique({ where: { username } })
    if (!user) throw AppError.unauthorized('用户名或密码错误')

    const valid = await bcrypt.compare(password, user.password)
    if (!valid) throw AppError.unauthorized('用户名或密码错误')

    if (user.status !== 1) throw AppError.forbidden('账号已被禁用')

    const tokens = generateToken(user)

    // 设置 httpOnly cookie（浏览器端自动携带）
    setAuthCookies(c, tokens.accessToken, tokens.refreshToken)

    return c.json<ApiResponse<LoginResponse>>({
      code: 200,
      message: '登录成功',
      data: { ...tokens, user: { ...user, password: undefined } as any },
    })
  })

  .post('/register', strictRateLimiter(), zValidator('json', registerSchema), async (c) => {
    const body = c.req.valid('json')

    const exists = await prisma.user.findFirst({
      where: { OR: [{ username: body.username }, ...(body.email ? [{ email: body.email }] : [])] },
    })
    if (exists) throw AppError.conflict('用户名或邮箱已存在')

    // 获取默认会员角色，若不存在则自动创建
    let defaultRole = await prisma.role.findUnique({ where: { slug: 'member' } })
    if (!defaultRole) {
      defaultRole = await prisma.role.create({
        data: { name: '普通会员', slug: 'member', permissions: '[]' },
      })
    }

    const hashed = await bcrypt.hash(body.password, 12)
    const user = await prisma.user.create({
      data: {
        username: body.username,
        password: hashed,
        nickname: body.nickname,
        email: body.email ?? '',
        phone: body.phone ?? '',
        roleId: defaultRole.id,
      },
    })

    const tokens = generateToken(user)

    // 设置 httpOnly cookie
    setAuthCookies(c, tokens.accessToken, tokens.refreshToken)

    return c.json<ApiResponse<LoginResponse>>({
      code: 201,
      message: '注册成功',
      data: { ...tokens, user: { ...user, password: undefined } as any },
    }, 201)
  })

  .post('/logout', async (c) => {
    clearAuthCookies(c)
    return c.json({ code: 200, message: '已退出登录' })
  })

  .get('/me', authGuard, async (c) => {
    const payload = c.get('user')

    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      select: { id: true, username: true, nickname: true, email: true, phone: true, avatar: true, roleId: true, status: true, createdAt: true, updatedAt: true },
    })
    if (!user) throw AppError.notFound('用户不存在')

    return c.json({ code: 200, data: user })
  })

  .post('/refresh', async (c) => {
    // 支持两种来源：body JSON 或 httpOnly cookie
    let refreshToken: string | undefined
    try {
      const body = await c.req.json()
      refreshToken = body.refreshToken
    } catch { /* body 为空，尝试 cookie */ }
    if (!refreshToken) {
      refreshToken = getCookie(c, 'refresh_token') ?? undefined
    }
    if (!refreshToken) throw AppError.badRequest('缺少 refreshToken')

    try {
      const decoded = jwt.verify(refreshToken, getSecret(), { issuer: 'dotcms' }) as any
      if (decoded.type !== 'refresh') throw AppError.badRequest('请使用 Refresh Token')

      const user = await prisma.user.findUnique({
        where: { id: decoded.id },
        select: { id: true, username: true, roleId: true, status: true },
      })
      if (!user || user.status !== 1) throw AppError.unauthorized('用户不存在或已禁用')

      const tokens = generateToken(user)

      // 更新 cookie
      setAuthCookies(c, tokens.accessToken, tokens.refreshToken)

      return c.json({ code: 200, message: '刷新成功', data: tokens })
    } catch (err) {
      if (err instanceof AppError) throw err
      throw AppError.unauthorized('无效的 Refresh Token')
    }
  })
