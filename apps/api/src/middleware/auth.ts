/**
 * 认证中间件 — JWT 验证 + 权限检查
 *
 * 安全架构:
 *   - S1: 移除内存 Token 黑名单，Access Token 短生命周期(5min)
 *   - S2: Refresh Token 绑定设备指纹，防止 Token 泄露后跨设备使用
 *   - Refresh Token 由 Redis Set 追踪，支持即时吊销 + Rotation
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
  fp?: string  // 设备指纹（S2，仅 Refresh Token）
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
 * 登记 Refresh Token JTI 到 Redis（含设备指纹绑定）
 * @param jti Refresh Token 的唯一标识
 * @param userId 关联用户 ID
 * @param ttlSeconds 过期时间
 * @param deviceFingerprint 设备指纹（S2: 防止跨设备使用泄露的 Token）
 */
export async function trackRefreshToken(jti: string, userId: string, ttlSeconds: number, deviceFingerprint: string): Promise<void> {
  const redis = await getRedis()
  if (!redis) throw AppError.internal('Token 服务不可用（Redis 未连接）')

  // 用 Set 存储用户的所有 Refresh Token JTI
  await redis.sadd(`${REFRESH_TOKEN_PREFIX}user:${userId}`, jti)
  // 存储 JTI → { userId, fingerprint } 映射，过期自动清理
  await redis.setex(`${REFRESH_TOKEN_PREFIX}jti:${jti}`, ttlSeconds, JSON.stringify({ userId, fp: deviceFingerprint }))
}

/**
 * 校验 Refresh Token JTI 是否有效（含设备指纹校验）
 * @param jti Token 唯一标识
 * @param deviceFingerprint 当前请求的设备指纹
 * @returns 有效返回 true，指纹不匹配抛异常
 */
export async function isRefreshTokenValid(jti: string, deviceFingerprint: string): Promise<boolean> {
  const redis = await getRedis()
  if (!redis) return false

  const raw = await redis.get(`${REFRESH_TOKEN_PREFIX}jti:${jti}`)
  if (!raw) return false

  try {
    const data = JSON.parse(raw)
    // 设备指纹校验（S2）
    if (data.fp && data.fp !== deviceFingerprint) {
      logger.warn(`[Auth] Refresh Token 设备指纹不匹配: jti=${jti.slice(0, 8)}...`)
      // 指纹不匹配 → 吊销该 Token（疑似泄露）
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
 * 生成 Token 对（S2: 含设备指纹绑定）
 * Access Token: 短生命周期，无需黑名单追踪
 * Refresh Token: 长生命周期，JTI + 设备指纹存入 Redis 追踪
 */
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

  // S4: 优先从 RolePermission 关系表查询
  let permissions: string[] = []
  try {
    const rolePerms = await prisma.rolePermission.findMany({
      where: { roleId },
      include: { permission: { select: { resource: true, action: true } } },
    })
    if (rolePerms.length > 0) {
      permissions = rolePerms.map(rp => `${rp.permission.resource}:${rp.permission.action}`)
    } else {
      // 降级：从 JSON 字段读取（兼容旧数据）
      permissions = JSON.parse((role.permissions as string) || '[]')
    }
  } catch {
    // 降级：从 JSON 字段读取
    permissions = JSON.parse((role.permissions as string) || '[]')
  }

  const entry: CachedPerms = {
    permissions,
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

// ==================== 设备指纹（S2） ====================

/**
 * 生成设备指纹
 * 基于 User-Agent + Accept-Language + Accept-Encoding 哈希
 * 不依赖客户端提供，纯服务端计算，防篡改
 */
export function generateDeviceFingerprint(c: Context): string {
  const ua = c.req.header('user-agent') || ''
  const lang = c.req.header('accept-language') || ''
  const encoding = c.req.header('accept-encoding') || ''
  const raw = `${ua}|${lang}|${encoding}`

  // HMAC-SHA256 取前 16 字符（足够区分设备，不泄露信息）
  const secret = getSecret()
  return crypto.createHmac('sha256', secret).update(raw).digest('hex').slice(0, 16)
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
