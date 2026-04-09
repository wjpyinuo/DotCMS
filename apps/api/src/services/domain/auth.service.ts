/**
 * Auth Service — 认证业务逻辑层
 *
 * 职责：封装登录/注册/登出/刷新的业务逻辑。
 * 与 HTTP 层（Cookie 设置、Token 签发）解耦。
 *
 * 安全架构 (2026-04-10 S1 重构):
 *   - Refresh Token JTI 存入 Redis 追踪，支持即时吊销
 *   - 刷新时吊销旧 Refresh Token（Rotation），防止重放
 *   - 登出同时吊销 Access + Refresh Token
 *   - 改密/禁用时批量吊销所有 Refresh Token
 */
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import { AppError } from '../../utils/errors'
import { logger } from '../../utils/logger'
import { userRepository } from '../../repositories/user.repository'
import {
  getSecret,
  generateToken,
  blacklistToken,
  trackRefreshToken,
  isRefreshTokenValid,
  revokeRefreshToken,
  revokeAllRefreshTokens,
  revokeAllUserTokens,
} from '../../middleware/auth'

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

// 内存降级：登录失败计数（登录限流可容忍内存降级，影响范围有限）
const memoryAttempts = new Map<string, { count: number; expires: number }>()

// ===== Helpers =====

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

// ===== Service =====

export class AuthService {
  /**
   * 用户登录
   * @param deviceFingerprint 设备指纹（由路由层从请求头计算）
   */
  async login(input: LoginInput, deviceFingerprint: string): Promise<{ user: AuthUser; tokens: TokenPair }> {
    const { username, password } = input

    if (await isAccountLocked(username)) {
      throw AppError.tooManyRequests('登录失败次数过多，账户已临时锁定 15 分钟')
    }

    const user = await userRepository.findByUsername(username)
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

    const { accessToken, refreshToken, refreshJti, refreshTtl } = generateToken(user, deviceFingerprint)

    // 登记 Refresh Token 到 Redis（用于吊销追踪）
    await trackRefreshToken(refreshJti, user.id, refreshTtl, deviceFingerprint)

    const authUser: AuthUser = {
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      email: user.email,
      roleId: user.roleId,
      status: user.status,
    }

    logger.info(`[Auth] 登录成功: ${username}`)
    return { user: authUser, tokens: { accessToken, refreshToken } }
  }

  /**
   * 用户注册
   * @param deviceFingerprint 设备指纹
   */
  async register(input: RegisterInput, deviceFingerprint: string): Promise<{ user: AuthUser; tokens: TokenPair }> {
    const exists = await userRepository.findByUsernameOrEmail(input.username, input.email)
    if (exists) throw AppError.conflict('用户名或邮箱已存在')

    let defaultRole = await userRepository.findRoleBySlug('member')
    if (!defaultRole) {
      defaultRole = await userRepository.createRole({ name: '普通会员', slug: 'member', permissions: '[]' })
    }

    const hashed = await bcrypt.hash(input.password, BCRYPT_ROUNDS)
    const user = await userRepository.create({
      username: input.username,
      password: hashed,
      nickname: input.nickname,
      email: input.email ?? '',
      phone: input.phone ?? '',
      roleId: defaultRole.id,
    })

    const { accessToken, refreshToken, refreshJti, refreshTtl } = generateToken(user, deviceFingerprint)
    await trackRefreshToken(refreshJti, user.id, refreshTtl, deviceFingerprint)

    const authUser: AuthUser = {
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      email: user.email,
      roleId: user.roleId,
      status: user.status,
    }

    logger.info(`[Auth] 注册成功: ${input.username}`)
    return { user: authUser, tokens: { accessToken, refreshToken } }
  }

  /**
   * 登出 — 吊销当前 Access Token + Refresh Token
   */
  async logout(accessToken: string | null, refreshToken: string | null): Promise<void> {
    // 吊销 Access Token（加入黑名单）
    if (accessToken) {
      try {
        const decoded = jwt.verify(accessToken, getSecret(), { issuer: 'dotcms' }) as JwtPayload
        if (decoded.jti && decoded.exp) {
          const ttl = decoded.exp - Math.floor(Date.now() / 1000)
          if (ttl > 0) await blacklistToken(decoded.jti, ttl)
        }
      } catch { /* token 无效或已过期，无需处理 */ }
    }

    // 吊销 Refresh Token（从 Redis 追踪中移除）
    if (refreshToken) {
      try {
        const decoded = jwt.verify(refreshToken, getSecret(), { issuer: 'dotcms' }) as JwtPayload
        if (decoded.jti && decoded.id) {
          await revokeRefreshToken(decoded.jti, decoded.id)
        }
      } catch { /* token 无效，无需处理 */ }
    }
  }

  /**
   * 获取当前用户信息
   */
  async getMe(userId: string) {
    const user = await userRepository.findById(userId)
    if (!user) throw AppError.notFound('用户不存在')
    return user
  }

  /**
   * 刷新 Token — Rotation: 吊销旧 Refresh Token，签发新对
   * @param refreshToken Refresh Token 字符串
   * @param deviceFingerprint 当前请求的设备指纹（用于校验设备一致性）
   */
  async refresh(refreshToken: string, deviceFingerprint: string): Promise<TokenPair> {
    try {
      const decoded = jwt.verify(refreshToken, getSecret(), { issuer: 'dotcms' }) as JwtPayload
      if (decoded.type !== 'refresh') throw AppError.badRequest('请使用 Refresh Token')

      // 校验 Refresh Token 是否在 Redis 中（未被吊销 + 设备指纹匹配）
      if (decoded.jti) {
        await isRefreshTokenValid(decoded.jti, deviceFingerprint) // 不匹配会抛异常
      }

      const user = await userRepository.findByIdForAuth(decoded.id)
      if (!user || user.status !== 1) throw AppError.unauthorized('用户不存在或已禁用')

      // Rotation: 吊销旧 Refresh Token
      if (decoded.jti) {
        await revokeRefreshToken(decoded.jti, decoded.id)
      }

      // 签发新 Token 对
      const { accessToken, refreshToken: newRefreshToken, refreshJti, refreshTtl } = generateToken(user, deviceFingerprint)
      await trackRefreshToken(refreshJti, user.id, refreshTtl, deviceFingerprint)

      return { accessToken, refreshToken: newRefreshToken }
    } catch (err) {
      if (err instanceof AppError) throw err
      throw AppError.unauthorized('无效的 Refresh Token')
    }
  }

  /**
   * 改密/禁用时吊销用户所有 Token
   */
  async revokeAll(userId: string): Promise<void> {
    await revokeAllUserTokens(userId)       // 吊销 Access Token（Redis 时间戳）
    await revokeAllRefreshTokens(userId)    // 吊销所有 Refresh Token
    logger.info(`[Auth] 已吊销用户 ${userId} 的所有 Token`)
  }
}

export const authService = new AuthService()
