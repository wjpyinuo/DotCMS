/**
 * 认证中间件 — JWT 验证 + 权限检查
 *
 * 安全架构 (2026-04-10 S1 重构):
 *   - 移除内存 Token 黑名单（多实例下不共享，存在认证绕过风险）
 *   - Access Token 短生命周期（默认 5 分钟），无需黑名单，过期即失效
 *   - Refresh Token 由 Redis Set 追踪，吊销仅需移除条目
 *   - 用户级即时吊销（改密/禁用）通过 Redis 时间戳实现
 *   - 无 Redis 时拒绝启动 Token 服务（fail-fast，不提供不安全的降级）
 *
 * Cookie 安全：
 *   - SameSite=Lax（兼容 OAuth 回调，同时防 CSRF）
 *   - httpOnly 防 XSS 窃取
 *   - 双通道：Authorization header → httpOnly cookie 兜底
 */
import { prisma } from '@dotcms/db'
import type { Context, Next } from 'hono'
import jwt from 'jsonwebtoken'
import crypto from 'node:crypto'
import { AppError } from '../utils/errors'
import { logger } from '../utils/logger'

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

// ==================== Redis 客户端 ====================

/** 获取 Redis 客户端（必须可用，否则 Token 服务不可用） */
async function getRedis() {
  try {
    const { getRedisClient } = await import('../services/cache')
    const redis = getRedisClient()
    if (redis && redis.status === 'ready') return redis
  } catch { /* not initialized */ }
  return null
}

// ==================== 密钥 ====================

export function getSecret(): string {
  const s = process.env.JWT_SECRET
  if (!s) throw new Error('JWT_SECRET 未设置')
  return s
}

// ==================== Token 黑名单（Redis Only） ====================

const BLACKLIST_PREFIX = 'jwt:blacklist:'

/**
 * 将 Token JTI 加入黑名单（仅 Redis）
 */
export async function blacklistToken(jti: string, ttlSeconds: number): Promise<void> {
  if (!jti || ttlSeconds <= 0) return

  const redis = await getRedis()
  if (redis) {
    await redis.setex(`${BLACKLIST_PREFIX}${jti}`, ttlSeconds, '1')
  } else {
    logger.warn('[Auth] Redis 不可用，Token 黑名单操作被跳过（短生命周期 Token 兜底）')
  }
}

/** 检查 Token JTI 是否在黑名单中 */
async function isTokenBlacklisted(jti: string): Promise<boolean> {
  if (!jti) return false
  const redis = await getRedis()
  if (!redis) return false // Redis 不可用时不阻断请求（Access Token 仅 5 分钟）
  return (await redis.exists(`${BLACKLIST_PREFIX}${jti}`)) === 1
}

// ==================== 用户级吊销（Redis Only） ====================

/**
 * 吊销用户所有 Token（改密/禁用时调用）
 * 记录时间戳，签发时间早于此时间的 Token 均视为已吊销
 */
export async function revokeAllUserTokens(userId: string): Promise<void> {
  const redis = await getRedis()
  if (redis) {
    await redis.set(`jwt:revoke:user:${userId}`, String(Date.now()))
  } else {
    logger.warn('[Auth] Redis 不可用，用户级 Token 吊销操作被跳过')
  }
}

/** 检查用户 Token 是否在用户级吊销之后签发 */
async function isUserTokenRevoked(userId: string, tokenIat: number): Promise<boolean> {
  const redis = await getRedis()
  if (!redis) return false // Redis 不可用时不阻断（短生命周期兜底）
  const revokedAt = await redis.get(`jwt:revoke:user:${userId}`)
  if (revokedAt) return tokenIat * 1000 < Number(revokedAt)
  return false
}

// ==================== Refresh Token 追踪 ====================

const REFRESH_TOKEN_PREFIX = 'jwt:refresh:'

/**
 * 登记 Refresh Token JTI 到 Redis
 * @param jti Refresh Token 的唯一标识
 * @param userId 关联用户 ID
 * @param ttlSeconds 过期时间（与 JWT 过期一致）
 */
export async function trackRefreshToken(jti: string, userId: string, ttlSeconds: number): Promise<void> {
  const redis = await getRedis()
  if (!redis) throw AppError.internal('Token 服务不可用（Redis 未连接）')

  // 用 Set 存储用户的所有 Refresh Token JTI，便于批量管理
  await redis.sadd(`${REFRESH_TOKEN_PREFIX}user:${userId}`, jti)
  // 同时存储 JTI → userId 映射，过期自动清理
  await redis.setex(`${REFRESH_TOKEN_PREFIX}jti:${jti}`, ttlSeconds, userId)
}

/**
 * 校验 Refresh Token JTI 是否有效（未被吊销）
 */
export async function isRefreshTokenValid(jti: string): Promise<boolean> {
  const redis = await getRedis()
  if (!redis) return false
  return (await redis.exists(`${REFRESH_TOKEN_PREFIX}jti:${jti}`)) === 1
}

/**
 * 吊销单个 Refresh Token
 */
export async function revokeRefreshToken(jti: string, userId: string): Promise<void> {
  const redis = await getRedis()
  if (!redis) return
  await redis.srem(`${REFRESH_TOKEN_PREFIX}user:${userId}`, jti)
  await redis.del(`${REFRESH_TOKEN_PREFIX}jti:${jti}`)
}

/**
 * 吊销用户所有 Refresh Token（改密/禁用时调用）
 */
export async function revokeAllRefreshTokens(userId: string): Promise<void> {
  const redis = await getRedis()
  if (!redis) return

  const key = `${REFRESH_TOKEN_PREFIX}user:${userId}`
  const jtis = await redis.smembers(key)
  if (jtis.length > 0) {
    const pipeline = redis.pipeline()
    for (const jti of jtis) {
      pipeline.del(`${REFRESH_TOKEN_PREFIX}jti:${jti}`)
    }
    pipeline.del(key)
    await pipeline.exec()
  }
}

// ==================== Cookie 工具 ====================

export function getCookie(c: Context, name: string): string | null {
  const cookieHeader = c.req.header('Cookie')
  if (!cookieHeader) return null
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : null
}

function extractToken(c: Context): string | null {
  const auth = c.req.header('Authorization')
  if (auth?.startsWith('Bearer ')) return auth.slice(7)
  const cookieToken = getCookie(c, 'access_token')
  if (cookieToken) return cookieToken
  return null
}

function getCookieAttrs() {
  const isProd = process.env.NODE_ENV === 'production'
  return {
    secure: isProd ? 'Secure; ' : '',
    sameSite: 'SameSite=Lax',
  }
}

export function setAuthCookies(c: Context, accessToken: string, refreshToken: string) {
  const { secure, sameSite } = getCookieAttrs()
  const accessMaxAge = parseExpiry(process.env.JWT_EXPIRES || '5m')
  const refreshMaxAge = parseExpiry(process.env.JWT_REFRESH_EXPIRES || '7d')

  c.header('Set-Cookie', [
    `access_token=${accessToken}; HttpOnly; ${secure}${sameSite}; Path=/; Max-Age=${accessMaxAge}`,
    `refresh_token=${refreshToken}; HttpOnly; ${secure}${sameSite}; Path=/api/auth; Max-Age=${refreshMaxAge}`,
  ].join(', '))
}

export function clearAuthCookies(c: Context) {
  const { secure, sameSite } = getCookieAttrs()

  c.header('Set-Cookie', [
    `access_token=; HttpOnly; ${secure}${sameSite}; Path=/; Max-Age=0`,
    `refresh_token=; HttpOnly; ${secure}${sameSite}; Path=/api/auth; Max-Age=0`,
  ].join(', '))
}

// ==================== Token 生成 ====================

/**
 * 生成 Token 对
 * Access Token: 短生命周期，无需黑名单追踪
 * Refresh Token: 长生命周期，JTI 存入 Redis 追踪
 */
export function generateToken(user: { id: string; username: string; roleId: string }) {
  const accessJti = crypto.randomUUID()
  const refreshJti = crypto.randomUUID()
  const payload = { id: user.id, username: user.username, roleId: user.roleId }

  const accessExpires = process.env.JWT_EXPIRES || '5m'
  const refreshExpires = process.env.JWT_REFRESH_EXPIRES || '7d'

  return {
    accessToken: jwt.sign({ ...payload, jti: accessJti, type: 'access' }, getSecret(), {
      expiresIn: accessExpires,
      issuer: 'dotcms',
      jwtid: accessJti,
    }),
    refreshToken: jwt.sign({ ...payload, jti: refreshJti, type: 'refresh' }, getSecret(), {
      expiresIn: refreshExpires,
      issuer: 'dotcms',
      jwtid: refreshJti,
    }),
    refreshJti,
    refreshTtl: parseExpiry(refreshExpires),
  }
}

// ==================== 认证守卫 ====================

async function verifyAccessToken(token: string): Promise<JwtPayload> {
  const decoded = jwt.verify(token, getSecret(), { issuer: 'dotcms' }) as JwtPayload
  if (decoded.type !== 'access') throw AppError.unauthorized('请使用 Access Token')

  // 检查用户级吊销（Redis，不可用则跳过 — 短生命周期兜底）
  if (decoded.iat && await isUserTokenRevoked(decoded.id, decoded.iat)) {
    throw AppError.unauthorized('Token 已被吊销，请重新登录')
  }

  return decoded
}

export async function authGuard(c: Context, next: Next) {
  const token = extractToken(c)
  if (!token) throw AppError.unauthorized()

  try {
    const decoded = await verifyAccessToken(token)
    c.set('user', decoded)
    await next()
  } catch (err) {
    if (err instanceof AppError) throw err
    if (err instanceof jwt.TokenExpiredError) throw AppError.unauthorized('Token 已过期')
    throw AppError.unauthorized('无效的 Token')
  }
}

export async function optionalAuth(c: Context, next: Next) {
  const token = extractToken(c)
  if (token) {
    try {
      const decoded = await verifyAccessToken(token)
      c.set('user', decoded)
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
const PERM_TTL = 5 * 60 * 1000

export function invalidatePermCache(roleId: string) {
  permCache.delete(roleId)
}

export function clearPermCache() {
  permCache.clear()
}

async function getCachedPermissions(roleId: string): Promise<CachedPerms> {
  const cached = permCache.get(roleId)
  if (cached && Date.now() < cached.expires) return cached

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

// ==================== 工具函数 ====================

/**
 * 解析过期时间字符串为秒数
 * 支持格式: "5m", "15m", "7d", "1h", "30s"
 */
function parseExpiry(expr: string): number {
  const match = expr.match(/^(\d+)([smhd])$/)
  if (!match) return 900 // 默认 15 分钟
  const value = parseInt(match[1], 10)
  switch (match[2]) {
    case 's': return value
    case 'm': return value * 60
    case 'h': return value * 3600
    case 'd': return value * 86400
    default: return 900
  }
}
