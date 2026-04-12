/**
 * 认证中间件 — JWT 验证 + 权限检查
 *
 * A3 重构：Cookie/设备指纹逻辑已迁移到 services/auth-cookies.ts
 * 本文件仅保留：Token 管理、中间件守卫、权限检查
 *
 * 安全架构:
 *   - S1: 移除内存 Token 黑名单，Access Token 短生命周期(5min)
 *   - S2: Refresh Token 绑定设备指纹，防止 Token 泄露后跨设备使用
 *   - Refresh Token 由 Redis Set 追踪，支持即时吊销 + Rotation
 *   - 无 Redis 时拒绝启动 Token 服务（fail-fast，不提供不安全的降级）
 */
import { AppError } from '../utils/errors'
import { prisma } from '@dotcms/db'
import type { Context, Next } from 'hono'
import jwt from 'jsonwebtoken'
import crypto from 'node:crypto'
import { AppError } from '../utils/errors'
import { logger } from '../utils/logger'
import { extractAccessToken, parseExpiry } from '../services/auth-cookies'

export interface JwtPayload {
  id: string
  username: string
  roleId: string
  jti: string
  type: 'access' | 'refresh'
  fp?: string
  iat?: number
  exp?: number
}

declare module 'hono' {
  interface ContextVariableMap {
    user: JwtPayload
  }
}

// ==================== Redis 客户端 ====================

async function getRedis() {
  try {
    const { getRedisClient } = await import('../services/cache')
    const redis = getRedisClient()
    if (redis && redis.status === 'ready') return redis
  } catch {
    /* not initialized */
  }
  return null
}

// ==================== 密钥 ====================

export function getSecret(): string {
  const s = process.env.JWT_SECRET
  if (!s) throw AppError.internal('JWT_SECRET 未配置')
  return s
}

// ==================== Token 黑名单（Redis Only） ====================

const BLACKLIST_PREFIX = 'jwt:blacklist:'

export async function blacklistToken(jti: string, ttlSeconds: number): Promise<void> {
  if (!jti || ttlSeconds <= 0) return
  const redis = await getRedis()
  if (redis) {
    await redis.setex(`${BLACKLIST_PREFIX}${jti}`, ttlSeconds, '1')
  } else {
    logger.warn('[Auth] Redis 不可用，Token 黑名单操作被跳过')
  }
}

async function isTokenBlacklisted(jti: string): Promise<boolean> {
  if (!jti) return false
  const redis = await getRedis()
  if (!redis) return false
  return (await redis.exists(`${BLACKLIST_PREFIX}${jti}`)) === 1
}

// ==================== 用户级吊销 ====================

export async function revokeAllUserTokens(userId: string): Promise<void> {
  const redis = await getRedis()
  if (redis) {
    await redis.set(`jwt:revoke:user:${userId}`, String(Date.now()))
  } else {
    logger.warn('[Auth] Redis 不可用，用户级 Token 吊销操作被跳过')
  }
}

async function isUserTokenRevoked(userId: string, tokenIat: number): Promise<boolean> {
  const redis = await getRedis()
  if (!redis) return false
  const revokedAt = await redis.get(`jwt:revoke:user:${userId}`)
  if (revokedAt) return tokenIat * 1000 < Number(revokedAt)
  return false
}

// ==================== Refresh Token 追踪 ====================

const REFRESH_TOKEN_PREFIX = 'jwt:refresh:'

export async function trackRefreshToken(
  jti: string,
  userId: string,
  ttlSeconds: number,
  deviceFingerprint: string,
): Promise<void> {
  const redis = await getRedis()
  if (!redis) throw AppError.internal('Token 服务不可用（Redis 未连接）')
  await redis.sadd(`${REFRESH_TOKEN_PREFIX}user:${userId}`, jti)
  await redis.setex(`${REFRESH_TOKEN_PREFIX}jti:${jti}`, ttlSeconds, JSON.stringify({ userId, fp: deviceFingerprint }))
}

export async function isRefreshTokenValid(jti: string, deviceFingerprint: string): Promise<boolean> {
  const redis = await getRedis()
  if (!redis) return false
  const raw = await redis.get(`${REFRESH_TOKEN_PREFIX}jti:${jti}`)
  if (!raw) return false
  try {
    const data = JSON.parse(raw)
    if (data.fp && data.fp !== deviceFingerprint) {
      logger.warn(`[Auth] Refresh Token 设备指纹不匹配: jti=${jti.slice(0, 8)}...`)
      await redis.srem(`${REFRESH_TOKEN_PREFIX}user:${data.userId}`, jti)
      await redis.del(`${REFRESH_TOKEN_PREFIX}jti:${jti}`)
      throw AppError.unauthorized('Refresh Token 设备异常，请重新登录')
    }
    return true
  } catch (err) {
    if (err instanceof AppError) throw err
    return false
  }
}

export async function revokeRefreshToken(jti: string, userId: string): Promise<void> {
  const redis = await getRedis()
  if (!redis) return
  await redis.srem(`${REFRESH_TOKEN_PREFIX}user:${userId}`, jti)
  await redis.del(`${REFRESH_TOKEN_PREFIX}jti:${jti}`)
}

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

// ==================== Token 生成 ====================

export function generateToken(user: { id: string; username: string; roleId: string }, deviceFingerprint: string) {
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
    refreshToken: jwt.sign({ ...payload, jti: refreshJti, type: 'refresh', fp: deviceFingerprint }, getSecret(), {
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
  if (decoded.iat && (await isUserTokenRevoked(decoded.id, decoded.iat))) {
    throw AppError.unauthorized('Token 已被吊销，请重新登录')
  }
  return decoded
}

export async function authGuard(c: Context, next: Next) {
  const token = extractAccessToken(c)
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
  const token = extractAccessToken(c)
  if (token) {
    try {
      const decoded = await verifyAccessToken(token)
      c.set('user', decoded)
    } catch {
      /* 静默 */
    }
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

async function getCachedPermissions(roleId: string, siteId?: string): Promise<CachedPerms> {
  const cacheKey = siteId ? `${roleId}:${siteId}` : roleId
  const cached = permCache.get(cacheKey)
  if (cached && Date.now() < cached.expires) return cached

  if (permCache.size >= PERM_CACHE_MAX) {
    const oldest = permCache.keys().next().value!
    permCache.delete(oldest)
  }

  // 查找角色：优先站点级角色，降级到全局角色
  let role = await prisma.role.findFirst({ where: { id: roleId } })
  if (!role) throw AppError.forbidden('角色不存在')

  // 如果指定了站点且不是默认站点，尝试查找站点级同名角色
  if (siteId && siteId !== 'default' && role.siteId === 'default') {
    const siteRole = await prisma.role.findFirst({
      where: { slug: role.slug, tenantId: role.tenantId, siteId },
    })
    if (siteRole) {
      role = siteRole
    }
    // 无站点级角色 → 降级使用全局角色
  }

  const rolePerms = await prisma.rolePermission.findMany({
    where: { roleId: role.id },
    include: { permission: { select: { resource: true, action: true } } },
  })
  const permissions = rolePerms.map((rp) => `${rp.permission.resource}:${rp.permission.action}`)

  const entry: CachedPerms = { permissions, isSystem: role.isSystem, expires: Date.now() + PERM_TTL }
  permCache.set(cacheKey, entry)
  return entry
}

export function requirePermission(...permissions: string[]) {
  return async (c: Context, next: Next) => {
    const user = c.get('user')
    if (!user) throw AppError.unauthorized()
    // 站点级权限：优先查找当前站点的角色，降级到全局角色
    const siteId = c.get('siteId') || 'default'
    const { permissions: userPerms, isSystem } = await getCachedPermissions(user.roleId, siteId)
    if (isSystem) return next()
    const hasPermission = permissions.some((p) => userPerms.includes(p) || userPerms.includes('*'))
    if (!hasPermission) throw AppError.forbidden()
    await next()
  }
}
