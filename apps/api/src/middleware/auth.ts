import { prisma } from '@dotcms/db'
/**
 * 认证中间件 — JWT 验证 + 权限检查 + Token 黑名单
 *
 * 安全增强：
 *   - Access Token 默认 15 分钟（缩短暴露窗口）
 *   - Token 黑名单支持即时吊销（改密/禁用后旧 Token 立即失效）
 *   - Token 来源：Authorization header → httpOnly cookie 双通道
 *   - cookie 模式可防御 XSS 窃取 token
 */
import type { Context, Next } from 'hono'
import jwt from 'jsonwebtoken'
import crypto from 'node:crypto'
import { AppError } from '../utils/errors'

export interface JwtPayload {
  id: string
  username: string
  roleId: string
  jti: string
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

// ==================== Token 黑名单 ====================

const BLACKLIST_PREFIX = 'jwt:blacklist:'
const MAX_MEMORY_BLACKLIST = 10_000

/** 内存黑名单（无 Redis 降级方案） */
const memoryBlacklist = new Map<string, number>()

/** 定期清理过期条目 */
const blCleanupTimer = setInterval(() => {
  const now = Date.now()
  for (const [key, exp] of memoryBlacklist) {
    if (now > exp) memoryBlacklist.delete(key)
  }
}, 60_000)
blCleanupTimer.unref()

/**
 * 将 Token JTI 加入黑名单
 * @param jti JWT ID
 * @param ttlSeconds 剩余有效期（秒）
 */
export async function blacklistToken(jti: string, ttlSeconds: number): Promise<void> {
  if (!jti || ttlSeconds <= 0) return

  try {
    const { getRedisClient } = await import('../services/cache')
    const redis = getRedisClient()
    if (redis) {
      await redis.setex(`${BLACKLIST_PREFIX}${jti}`, ttlSeconds, '1')
      return
    }
  } catch { /* fallback */ }

  // 内存降级
  if (memoryBlacklist.size >= MAX_MEMORY_BLACKLIST) {
    // 淘汰最早的一批
    const entries = [...memoryBlacklist.entries()].sort((a, b) => a[1] - b[1])
    for (let i = 0; i < entries.length / 4; i++) memoryBlacklist.delete(entries[i][0])
  }
  memoryBlacklist.set(jti, Date.now() + ttlSeconds * 1000)
}

/**
 * 检查 Token JTI 是否在黑名单中
 */
async function isTokenBlacklisted(jti: string): Promise<boolean> {
  if (!jti) return false

  try {
    const { getRedisClient } = await import('../services/cache')
    const redis = getRedisClient()
    if (redis) {
      return (await redis.exists(`${BLACKLIST_PREFIX}${jti}`)) === 1
    }
  } catch { /* fallback */ }

  const entry = memoryBlacklist.get(jti)
  if (!entry) return false
  if (Date.now() > entry) { memoryBlacklist.delete(jti); return false }
  return true
}

/**
 * 吊销用户所有 Token（改密/禁用时调用）
 * 通过记录用户吊销时间戳实现
 */
export async function revokeAllUserTokens(userId: string): Promise<void> {
  try {
    const { getRedisClient } = await import('../services/cache')
    const redis = getRedisClient()
    if (redis) {
      // 记录用户级别吊销时间，后续验证时对比 token iat
      await redis.set(`jwt:revoke:user:${userId}`, String(Date.now()))
      return
    }
  } catch { /* fallback */ }

  // 内存降级：无法按用户维度吊销，依赖改密后的密码校验
}

/**
 * 检查用户 Token 是否在用户级吊销之后签发
 */
async function isUserTokenRevoked(userId: string, tokenIat: number): Promise<boolean> {
  try {
    const { getRedisClient } = await import('../services/cache')
    const redis = getRedisClient()
    if (redis) {
      const revokedAt = await redis.get(`jwt:revoke:user:${userId}`)
      if (revokedAt) return tokenIat * 1000 < Number(revokedAt)
    }
  } catch { /* no-op */ }
  return false
}

// ==================== Cookie 工具 ====================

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
  const auth = c.req.header('Authorization')
  if (auth?.startsWith('Bearer ')) return auth.slice(7)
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
  const secure = isProd ? 'Secure; ' : ''

  c.header('Set-Cookie', [
    `access_token=${accessToken}; HttpOnly; ${secure}SameSite=${sameSite}; Path=/; Max-Age=${60 * 15}`,
    `refresh_token=${refreshToken}; HttpOnly; ${secure}SameSite=${sameSite}; Path=/api/auth; Max-Age=${60 * 60 * 24 * 30}`,
  ].join(', '))
}

/**
 * 清除认证 Cookie
 * 注意：必须与 setAuthCookies 中的属性完全一致，否则浏览器可能忽略清除指令
 */
export function clearAuthCookies(c: Context) {
  const isProd = process.env.NODE_ENV === 'production'

  c.header('Set-Cookie', [
    `access_token=; HttpOnly; ${isProd ? 'Secure; ' : ''}SameSite=Strict; Path=/; Max-Age=0`,
    `refresh_token=; HttpOnly; ${isProd ? 'Secure; ' : ''}SameSite=Strict; Path=/api/auth; Max-Age=0`,
  ].join(', '))
}

// ==================== Token 生成 ====================

/**
 * 生成 Token（含 JTI 用于黑名单追踪）
 */
export function generateToken(user: { id: string; username: string; roleId: string }) {
  const jti = crypto.randomUUID()
  const payload = { id: user.id, username: user.username, roleId: user.roleId, jti }

  const accessExpires = process.env.JWT_EXPIRES || '15m'
  const refreshExpires = process.env.JWT_REFRESH_EXPIRES || '7d'

  return {
    accessToken: jwt.sign({ ...payload, type: 'access' }, getSecret(), {
      expiresIn: accessExpires,
      issuer: 'dotcms',
    }),
    refreshToken: jwt.sign({ ...payload, type: 'refresh' }, getSecret(), {
      expiresIn: refreshExpires,
      issuer: 'dotcms',
    }),
  }
}

// ==================== 认证守卫 ====================

/**
 * 验证并解码 Token（含黑名单检查）
 */
async function verifyAndDecodeToken(token: string): Promise<JwtPayload> {
  const decoded = jwt.verify(token, getSecret(), { issuer: 'dotcms' }) as JwtPayload

  // 1. 检查 Token 黑名单
  if (await isTokenBlacklisted(decoded.jti)) {
    throw AppError.unauthorized('Token 已被吊销')
  }

  // 2. 检查用户级吊销
  if (decoded.iat && await isUserTokenRevoked(decoded.id, decoded.iat)) {
    throw AppError.unauthorized('Token 已被吊销，请重新登录')
  }

  return decoded
}

/**
 * 必须认证
 */
export async function authGuard(c: Context, next: Next) {
  const token = extractToken(c)
  if (!token) throw AppError.unauthorized()

  try {
    const decoded = await verifyAndDecodeToken(token)
    if (decoded.type === 'refresh') throw AppError.unauthorized('请使用 Access Token')
    c.set('user', decoded)
    await next()
  } catch (err) {
    if (err instanceof AppError) throw err
    if (err instanceof jwt.TokenExpiredError) throw AppError.unauthorized('Token 已过期')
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
      const decoded = await verifyAndDecodeToken(token)
      if (decoded.type !== 'refresh') c.set('user', decoded)
    } catch { /* 静默 */ }
  }
  await next()
}

// ==================== 权限缓存 ====================

interface CachedPerms {
  permissions: string[]
  isSystem: boolean
  expires: number
}

const PERM_CACHE_MAX = 1000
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

  // LRU 淘汰：超限时移除最早条目
  if (permCache.size >= PERM_CACHE_MAX) {
    const oldest = permCache.keys().next().value!
    permCache.delete(oldest)
  }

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
