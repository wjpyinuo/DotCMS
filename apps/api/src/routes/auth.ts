/**
 * 认证路由
 */
import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import bcrypt from 'bcrypt'
import { loginSchema, registerSchema } from '@dotcms/shared/schemas'
import { authGuard, generateToken } from '../middleware/auth'
import { strictRateLimiter } from '../middleware/rate-limit'
import { AppError } from '../utils/errors'
import type { ApiResponse, LoginResponse } from '@dotcms/shared'

export const authRoutes = new Hono()
  .post('/login', strictRateLimiter(), zValidator('json', loginSchema), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const { username, password } = c.req.valid('json')

    const user = await prisma.user.findUnique({ where: { username } })
    if (!user) throw AppError.unauthorized('用户名或密码错误')

    const valid = await bcrypt.compare(password, user.password)
    if (!valid) throw AppError.unauthorized('用户名或密码错误')

    if (user.status !== 1) throw AppError.forbidden('账号已被禁用')

    const tokens = generateToken(user)
    return c.json<ApiResponse<LoginResponse>>({
      code: 200,
      message: '登录成功',
      data: { ...tokens, user: { ...user, password: undefined } as any },
    })
  })

  .post('/register', strictRateLimiter(), zValidator('json', registerSchema), async (c) => {
    const { prisma } = await import('@dotcms/db')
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
    return c.json<ApiResponse<LoginResponse>>({
      code: 201,
      message: '注册成功',
      data: { ...tokens, user: { ...user, password: undefined } as any },
    }, 201)
  })

  .get('/me', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const payload = c.get('user')

    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      select: { id: true, username: true, nickname: true, email: true, phone: true, avatar: true, roleId: true, status: true, createdAt: true, updatedAt: true },
    })
    if (!user) throw AppError.notFound('用户不存在')

    return c.json({ code: 200, data: user })
  })

  .post('/refresh', async (c) => {
    const jwt = await import('jsonwebtoken')
    const { refreshToken } = await c.req.json()
    if (!refreshToken) throw AppError.badRequest('缺少 refreshToken')

    try {
      const decoded = jwt.verify(refreshToken, process.env.JWT_SECRET!, { issuer: 'dotcms' }) as any
      if (decoded.type !== 'refresh') throw AppError.badRequest('请使用 Refresh Token')

      const { prisma } = await import('@dotcms/db')
      const user = await prisma.user.findUnique({
        where: { id: decoded.id },
        select: { id: true, username: true, roleId: true, status: true },
      })
      if (!user || user.status !== 1) throw AppError.unauthorized('用户不存在或已禁用')

      const tokens = generateToken(user)
      return c.json({ code: 200, message: '刷新成功', data: tokens })
    } catch {
      throw AppError.unauthorized('无效的 Refresh Token')
    }
  })
