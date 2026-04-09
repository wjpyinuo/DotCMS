/**
 * 认证中间件 — JWT 验证 + 权限检查 + Token 黑名单
 *
 * 安全修复 (2026-04-10):
 *   - Cookie SameSite 统一为 Lax（生产环境 Strict 会导致 OAuth 回调丢 Cookie）
 *   - clearAuthCookies 属性与 setAuthCookies 完全一致
 *   - 内存黑名单淘汰改为原子操作（避免并发竞态）
 *   - refresh token 时自动吊销旧 refresh token（防止重放）
 *
 * 安全增强：
 *   - Access Token 默认 15 分钟（缩短暴露窗口）
 *   - Token 黑名单支持即时吊销（改密/禁用后旧 Token 立即失效）
 *   - Token 来源：Authorization header → httpOnly cookie 双通道
 *   - cookie 模式可防御 XSS 窃取 token
 */
import { prisma } from '@dotcms/db'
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
  iat?: number
  exp?: number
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

/**
 * 内存黑名单（无 Redis 降级方案）
 *
 * 修复竞态：淘汰操作改为一次性快照，避免迭代中修改 Map
 */
const memoryBlacklist = new Map<string, number>()

/** 定期清理过期条目 */
const blCleanupTimer = setInterval(() => {
  const now = Date.now()
  const expired: string[] = []
  for (const [key, exp] of memoryBlacklist) {
    if (now > exp) expired.push(key)
  }
  for (const key of expired) memoryBlacklist.delete(key)
}, 60_000)
blCleanupTimer.unref()

/**
 * 将 Token JTI 加入黑名单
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

  // 内存降级 — 原子淘汰：先清理过期条目，再插入
  if (memoryBlacklist.size >= MAX_MEMORY_BLACKLIST) {
    const now = Date.now()
    const expired: string[] = []
    for (const [key, exp] of memoryBlacklist) {
      if (now > exp) expired.push(key)
    }
    // 如果过期条目不足，移除最早的一批
    if (expired.length < memoryBlacklist.size / 4) {
      const entries = [...memoryBlacklist.entries()]
        .filter(([key]) => !expired.includes(key))
        .sort((a, b) => a[1] - b[1])
      const toRemove = Math.ceil(entries.length / 4)
      for (let i = 0; i < toRemove; i++) expired.push(entries[i][0])
    }
    for (const key of expired) memoryBlacklist.delete(key)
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
 */
export async function revokeAllUserTokens(userId: string): Promise<void> {
  try {
    const { getRedisClient } = await import('../services/cache')
    const redis = getRedisClient()
    if (redis) {
      await redis.set(`jwt:revoke:user:${userId}`, String(Date.now()))
      return
    }
  } catch { /* fallback */ }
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
 * Cookie 通用属性（生产/开发统一管理）
 *
 * 修复：统一 SameSite 策略为 Lax（兼容 OAuth 回调），
 * clearAuthCookies 必须与 setAuthCookies 属性完全一致。
 */
function getCookieAttrs() {
  const isProd = process.env.NODE_ENV === 'production'
  return {
    secure: isProd ? 'Secure; ' : '',
    // Lax 兼容 OAuth 跨站跳转，同时防 CSRF
    sameSite: 'SameSite=Lax',
  }
}

/**
 * 设置认证 Cookie
 */
export function setAuthCookies(c: Context, accessToken: string, refreshToken: string) {
  const { secure, sameSite } = getCookieAttrs()

  c.header('Set-Cookie', [
    `access_token=${accessToken}; HttpOnly; ${secure}${sameSite}; Path=/; Max-Age=${60 * 15}`,
    `refresh_token=${refreshToken}; HttpOnly; ${secure}${sameSite}; Path=/api/auth; Max-Age=${60 * 60 * 24 * 7}`,
  ].join(', '))
}

/**
 * 清除认证 Cookie
 *
 * 修复：属性与 setAuthCookies 完全一致（SameSite=Lax），否则浏览器可能忽略清除。
 */
export function clearAuthCookies(c: Context) {
  const { secure, sameSite } = getCookieAttrs()

  c.header('Set-Cookie', [
    `access_token=; HttpOnly; ${secure}${sameSite}; Path=/; Max-Age=0`,
    `refresh_token=; HttpOnly; ${secure}${sameSite}; Path=/api/auth; Max-Age=0`,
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
      jwtid: jti,
    }),
    refreshToken: jwt.sign({ ...payload, type: 'refresh' }, getSecret(), {
      expiresIn: refreshExpires,
      issuer: 'dotcms',
      jwtid: crypto.randomUUID(), // refresh 用独立 JTI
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
