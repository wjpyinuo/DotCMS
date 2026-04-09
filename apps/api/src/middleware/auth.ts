import { prisma } from '@dotcms/db'
/**
 * 认证中间件 — JWT 验证 + 权限检查
 *
 * 安全增强：
 *   - Token 来源：Authorization header → httpOnly cookie 双通道
 *   - cookie 模式可防御 XSS 窃取 token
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

export function getSecret(): string {
  const s = process.env.JWT_SECRET
  if (!s) throw new Error('JWT_SECRET 未设置')
  return s
}

/**
 * 从 Cookie 中提取指定值
 */
export function getCookie(c: Context, name: string): string | null {
  const cookieHeader = c.req.header('Cookie')
  if (!cookieHeader) return null
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : null
}

/**
 * 提取 Token：优先 Authorization header，其次 httpOnly cookie
 */
function extractToken(c: Context): string | null {
  // 1. Authorization header（API 客户端）
  const auth = c.req.header('Authorization')
  if (auth?.startsWith('Bearer ')) return auth.slice(7)
  // 2. httpOnly cookie（浏览器）
  const cookieToken = getCookie(c, 'access_token')
  if (cookieToken) return cookieToken
  return null
}

/**
 * 设置认证 Cookie
 */
export function setAuthCookies(c: Context, accessToken: string, refreshToken: string) {
  const isProd = process.env.NODE_ENV === 'production'
  const sameSite = isProd ? 'Strict' : 'Lax'

  c.header('Set-Cookie', [
    `access_token=${accessToken}; HttpOnly; ${isProd ? 'Secure; ' : ''}SameSite=${sameSite}; Path=/; Max-Age=${60 * 15}`,
    `refresh_token=${refreshToken}; HttpOnly; ${isProd ? 'Secure; ' : ''}SameSite=${sameSite}; Path=/api/auth; Max-Age=${60 * 60 * 24 * 30}`,
  ].join(', '))
}

/**
 * 清除认证 Cookie
 */
export function clearAuthCookies(c: Context) {
  c.header('Set-Cookie', [
    'access_token=; HttpOnly; Path=/; Max-Age=0',
    'refresh_token=; HttpOnly; Path=/api/auth; Max-Age=0',
  ].join(', '))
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

// ========== 权限缓存（消除 N+1） ==========
interface CachedPerms {
  permissions: string[]
  isSystem: boolean
  expires: number
}
const permCache = new Map<string, CachedPerms>()
const PERM_TTL = 5 * 60 * 1000 // 5 分钟

export function invalidatePermCache(roleId: string) {
  permCache.delete(roleId)
}

export function clearPermCache() {
  permCache.clear()
}

async function getCachedPermissions(roleId: string): Promise<CachedPerms> {
  const cached = permCache.get(roleId)
  if (cached && Date.now() < cached.expires) return cached

  const role = await prisma.role.findUnique({ where: { id: roleId } })
  if (!role) throw AppError.forbidden('角色不存在')

  const entry: CachedPerms = {
    permissions: JSON.parse((role.permissions as string) || '[]'),
    isSystem: role.isSystem,
    expires: Date.now() + PERM_TTL,
  }
  permCache.set(roleId, entry)
  return entry
}

/**
 * 权限检查 — 带缓存
 */
export function requirePermission(...permissions: string[]) {
  return async (c: Context, next: Next) => {
    const user = c.get('user')
    if (!user) throw AppError.unauthorized()

    const { permissions: userPerms, isSystem } = await getCachedPermissions(user.roleId)
    if (isSystem) return next()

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
