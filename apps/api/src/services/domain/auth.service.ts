/**
 * Auth Service — 认证业务逻辑层
 *
 * 职责：封装登录/注册/登出/刷新的业务逻辑。
 * 与 HTTP 层（Cookie 设置、Token 签发）解耦。
 */
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import { prisma } from '@dotcms/db'
import { AppError } from '../../utils/errors'
import { logger } from '../../utils/logger'

// ===== Types =====

export interface LoginInput {
  username: string
  password: string
}

export interface RegisterInput {
  username: string
  password: string
  nickname: string
  email?: string
  phone?: string
}

export interface AuthUser {
  id: string
  username: string
  nickname: string
  email: string
  roleId: string
  status: number
}

export interface TokenPair {
  accessToken: string
  refreshToken: string
}

export interface JwtPayload {
  id: string
  username: string
  roleId: string
  jti: string
  type: 'access' | 'refresh'
  iat?: number
  exp?: number
}

// ===== Constants =====

const LOGIN_LOCK_PREFIX = 'auth:login-lock:'
const LOGIN_ATTEMPT_PREFIX = 'auth:login-attempt:'
const MAX_LOGIN_ATTEMPTS = 5
const LOCK_WINDOW_SEC = 600
const LOCK_DURATION_SEC = 900
const BCRYPT_ROUNDS = 12

// 内存降级：登录失败计数
const memoryAttempts = new Map<string, { count: number; expires: number }>()

// ===== Helpers =====

function getSecret(): string {
  const s = process.env.JWT_SECRET
  if (!s) throw new Error('JWT_SECRET 未设置')
  return s
}

async function getRedis() {
  try {
    const { getRedisClient } = await import('../cache')
    const redis = getRedisClient()
    if (redis && redis.status === 'ready') return redis
  } catch { /* no-op */ }
  return null
}

// ===== Login Lock =====

async function isAccountLocked(username: string): Promise<boolean> {
  const redis = await getRedis()
  if (redis) {
    return (await redis.exists(`${LOGIN_LOCK_PREFIX}${username}`)) === 1
  }
  const entry = memoryAttempts.get(`${LOGIN_LOCK_PREFIX}${username}`)
  return !!entry && Date.now() < entry.expires
}

async function recordLoginFailure(username: string): Promise<{ locked: boolean; remaining: number }> {
  const redis = await getRedis()
  if (redis) {
    const key = `${LOGIN_ATTEMPT_PREFIX}${username}`
    const count = await redis.incr(key)
    if (count === 1) await redis.expire(key, LOCK_WINDOW_SEC)

    if (count >= MAX_LOGIN_ATTEMPTS) {
      await redis.setex(`${LOGIN_LOCK_PREFIX}${username}`, LOCK_DURATION_SEC, '1')
      await redis.del(key)
      return { locked: true, remaining: 0 }
    }
    return { locked: false, remaining: MAX_LOGIN_ATTEMPTS - count }
  }

  // 内存降级
  const key = `${LOGIN_ATTEMPT_PREFIX}${username}`
  const now = Date.now()
  let entry = memoryAttempts.get(key)
  if (!entry || now > entry.expires) {
    entry = { count: 0, expires: now + LOCK_WINDOW_SEC * 1000 }
  }
  entry.count++
  memoryAttempts.set(key, entry)

  if (entry.count >= MAX_LOGIN_ATTEMPTS) {
    memoryAttempts.set(`${LOGIN_LOCK_PREFIX}${username}`, { count: 1, expires: now + LOCK_DURATION_SEC * 1000 })
    memoryAttempts.delete(key)
    return { locked: true, remaining: 0 }
  }
  return { locked: false, remaining: MAX_LOGIN_ATTEMPTS - entry.count }
}

async function clearLoginAttempts(username: string): Promise<void> {
  const redis = await getRedis()
  if (redis) {
    await redis.del(`${LOGIN_ATTEMPT_PREFIX}${username}`)
    return
  }
  memoryAttempts.delete(`${LOGIN_ATTEMPT_PREFIX}${username}`)
}

// ===== Token Blacklist =====

const BLACKLIST_PREFIX = 'jwt:blacklist:'

export async function blacklistToken(jti: string, ttlSeconds: number): Promise<void> {
  if (!jti || ttlSeconds <= 0) return
  const redis = await getRedis()
  if (redis) {
    await redis.setex(`${BLACKLIST_PREFIX}${jti}`, ttlSeconds, '1')
    return
  }
  // 内存降级复用 middleware/auth 中的实现
}

// ===== Service =====

export class AuthService {
  /**
   * 用户登录
   * @returns 用户信息 + token 对
   */
  async login(input: LoginInput): Promise<{ user: AuthUser; tokens: TokenPair }> {
    const { username, password } = input

    if (await isAccountLocked(username)) {
      throw AppError.tooManyRequests('登录失败次数过多，账户已临时锁定 15 分钟')
    }

    const user = await prisma.user.findUnique({ where: { username } })
    if (!user) {
      const result = await recordLoginFailure(username)
      if (result.locked) throw AppError.tooManyRequests('登录失败次数过多，账户已临时锁定 15 分钟')
      throw AppError.unauthorized('用户名或密码错误')
    }

    const valid = await bcrypt.compare(password, user.password)
    if (!valid) {
      const result = await recordLoginFailure(username)
      if (result.locked) throw AppError.tooManyRequests('登录失败次数过多，账户已临时锁定 15 分钟')
      throw AppError.unauthorized('用户名或密码错误')
    }

    if (user.status !== 1) throw AppError.forbidden('账号已被禁用')

    await clearLoginAttempts(username)

    const tokens = this.generateTokens(user)
    const authUser: AuthUser = {
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      email: user.email,
      roleId: user.roleId,
      status: user.status,
    }

    logger.info(`[Auth] 登录成功: ${username}`)
    return { user: authUser, tokens }
  }

  /**
   * 用户注册
   */
  async register(input: RegisterInput): Promise<{ user: AuthUser; tokens: TokenPair }> {
    const exists = await prisma.user.findFirst({
      where: { OR: [{ username: input.username }, ...(input.email ? [{ email: input.email }] : [])] },
    })
    if (exists) throw AppError.conflict('用户名或邮箱已存在')

    // 获取或创建默认会员角色
    let defaultRole = await prisma.role.findUnique({ where: { slug: 'member' } })
    if (!defaultRole) {
      defaultRole = await prisma.role.create({
        data: { name: '普通会员', slug: 'member', permissions: '[]' },
      })
    }

    const hashed = await bcrypt.hash(input.password, BCRYPT_ROUNDS)
    const user = await prisma.user.create({
      data: {
        username: input.username,
        password: hashed,
        nickname: input.nickname,
        email: input.email ?? '',
        phone: input.phone ?? '',
        roleId: defaultRole.id,
      },
    })

    const tokens = this.generateTokens(user)
    const authUser: AuthUser = {
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      email: user.email,
      roleId: user.roleId,
      status: user.status,
    }

    logger.info(`[Auth] 注册成功: ${input.username}`)
    return { user: authUser, tokens }
  }

  /**
   * 登出 — 吊销当前 token
   */
  async logout(accessToken: string | null): Promise<void> {
    if (!accessToken) return

    try {
      const decoded = jwt.verify(accessToken, getSecret(), { issuer: 'dotcms' }) as JwtPayload
      if (decoded.jti && decoded.exp) {
        const ttl = decoded.exp - Math.floor(Date.now() / 1000)
        if (ttl > 0) await blacklistToken(decoded.jti, ttl)
      }
    } catch {
      // token 无效或已过期，无需处理
    }
  }

  /**
   * 获取当前用户信息
   */
  async getMe(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true, username: true, nickname: true, email: true,
        phone: true, avatar: true, roleId: true, status: true,
        createdAt: true, updatedAt: true,
      },
    })
    if (!user) throw AppError.notFound('用户不存在')
    return user
  }

  /**
   * 刷新 Token
   */
  async refresh(refreshToken: string): Promise<TokenPair> {
    try {
      const decoded = jwt.verify(refreshToken, getSecret(), { issuer: 'dotcms' }) as { id: string; type: string }
      if (decoded.type !== 'refresh') throw AppError.badRequest('请使用 Refresh Token')

      const user = await prisma.user.findUnique({
        where: { id: decoded.id },
        select: { id: true, username: true, roleId: true, status: true },
      })
      if (!user || user.status !== 1) throw AppError.unauthorized('用户不存在或已禁用')

      return this.generateTokens(user)
    } catch (err) {
      if (err instanceof AppError) throw err
      throw AppError.unauthorized('无效的 Refresh Token')
    }
  }

  /**
   * 签发 Token 对
   */
  private generateTokens(user: { id: string; username: string; roleId: string }): TokenPair {
    const crypto = require('node:crypto')
    const jti = crypto.randomUUID()
    const payload = { id: user.id, username: user.username, roleId: user.roleId, jti }
    const secret = getSecret()
    const accessExpires = process.env.JWT_EXPIRES || '15m'
    const refreshExpires = process.env.JWT_REFRESH_EXPIRES || '7d'

    return {
      accessToken: jwt.sign({ ...payload, type: 'access' }, secret, { expiresIn: accessExpires, issuer: 'dotcms' }),
      refreshToken: jwt.sign({ ...payload, type: 'refresh' }, secret, { expiresIn: refreshExpires, issuer: 'dotcms' }),
    }
  }
}

export const authService = new AuthService()
