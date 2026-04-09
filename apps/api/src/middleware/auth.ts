/**
 * 认证中间件 — JWT 验证 + 权限检查
 */
import type { Context, Next } from 'hono'
import jwt from 'jsonwebtoken'
import { AppError } from '../utils/errors'

export interface JwtPayload {
  id: string
  username: string
  roleId: string
  type: 'access' | 'refresh'
}

// 扩展 Hono Context 变量
declare module 'hono' {
  interface ContextVariableMap {
    user: JwtPayload
  }
}

function getSecret(): string {
  const s = process.env.JWT_SECRET
  if (!s) throw new Error('JWT_SECRET 未设置')
  return s
}

function extractToken(c: Context): string | null {
  const auth = c.req.header('Authorization')
  if (auth?.startsWith('Bearer ')) return auth.slice(7)
  return null
}

/**
 * 必须认证
 */
export async function authGuard(c: Context, next: Next) {
  const token = extractToken(c)
  if (!token) throw AppError.unauthorized()

  try {
    const decoded = jwt.verify(token, getSecret(), { issuer: 'dotcms' }) as JwtPayload
    if (decoded.type === 'refresh') throw AppError.unauthorized('请使用 Access Token')
    c.set('user', decoded)
    await next()
  } catch (err) {
    if (err instanceof AppError) throw err
    if ((err as any).name === 'TokenExpiredError') throw AppError.unauthorized('Token 已过期')
    throw AppError.unauthorized('无效的 Token')
  }
}

/**
 * 可选认证 — 有 token 就解析，没有也放行
 */
export async function optionalAuth(c: Context, next: Next) {
  const token = extractToken(c)
  if (token) {
    try {
      const decoded = jwt.verify(token, getSecret(), { issuer: 'dotcms' }) as JwtPayload
      if (decoded.type !== 'refresh') c.set('user', decoded)
    } catch { /* 静默 */ }
  }
  await next()
}

/**
 * 权限检查
 */
export function requirePermission(...permissions: string[]) {
  return async (c: Context, next: Next) => {
    const user = c.get('user')
    if (!user) throw AppError.unauthorized()

    const { prisma } = await import('@dotcms/db')
    const role = await prisma.role.findUnique({ where: { id: user.roleId } })
    if (!role) throw AppError.forbidden('角色不存在')
    if (role.isSystem) return next()

    const userPerms: string[] = JSON.parse((role.permissions as string) || '[]')
    const hasPermission = permissions.some(p => userPerms.includes(p) || userPerms.includes('*'))
    if (!hasPermission) throw AppError.forbidden()

    await next()
  }
}

/**
 * 生成 Token
 */
export function generateToken(user: { id: string; username: string; roleId: string }) {
  const payload = { id: user.id, username: user.username, roleId: user.roleId }
  return {
    accessToken: jwt.sign({ ...payload, type: 'access' }, getSecret(), {
      expiresIn: process.env.JWT_EXPIRES || '7d',
      issuer: 'dotcms',
    }),
    refreshToken: jwt.sign({ ...payload, type: 'refresh' }, getSecret(), {
      expiresIn: '30d',
      issuer: 'dotcms',
    }),
  }
}
