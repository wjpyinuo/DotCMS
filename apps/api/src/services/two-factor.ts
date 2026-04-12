/**
 * 双因素认证 (2FA) 服务 — TOTP (Time-based One-Time Password)
 *
 * 基于 RFC 6238，兼容 Google Authenticator / Microsoft Authenticator
 *
 * 流程:
 *   1. POST /2fa/setup → 生成密钥 + QR 码 URL → 用户扫码绑定
 *   2. POST /2fa/verify → 用户输入 6 位验证码 → 确认绑定
 *   3. POST /2fa/disable → 输入验证码后关闭
 *   4. 登录时: 若用户已绑定 2FA，需额外输入验证码
 */
import { Hono } from 'hono'
import { z } from 'zod'
import { zValidator } from '@hono/zod-validator'
import { ulidSchema } from '@dotcms/shared/schemas'
import crypto from 'node:crypto'
import { prisma } from '../utils/prisma-client'
import { authGuard } from '../middleware/auth'
import { logger } from '../utils/logger'
import { AppError } from '../utils/errors'
import { generateToken, trackRefreshToken } from '../middleware/auth'
import { setAuthCookies, generateDeviceFingerprint } from './auth-cookies'

// ===== TOTP 实现（无外部依赖） =====

const TOTP_DIGITS = 6
const TOTP_PERIOD = 30
const TOTP_ALGORITHM = 'sha1'

/**
 * HMAC-SHA1 生成 OTP
 */
function generateHOTP(secret: Buffer, counter: number): string {
  const buf = Buffer.alloc(8)
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0)
  buf.writeUInt32BE(counter & 0xffffffff, 4)

  const hmac = crypto.createHmac(TOTP_ALGORITHM, secret).update(buf).digest()
  const offset = hmac[hmac.length - 1] & 0x0f
  const code = ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff)

  return String(code % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0')
}

/**
 * 验证 TOTP（允许前后各一个时间窗口）
 */
function verifyTOTP(token: string, secret: Buffer): boolean {
  const counter = Math.floor(Date.now() / 1000 / TOTP_PERIOD)
  for (let i = -1; i <= 1; i++) {
    if (generateHOTP(secret, counter + i) === token) return true
  }
  return false
}

/**
 * 生成 base32 编码密钥
 */
function generateSecret(): { raw: Buffer; base32: string } {
  const raw = crypto.randomBytes(20)
  const base32 = raw.toString('base64').replace(/=/g, '').replace(/\+/g, 'A').replace(/\//g, 'B')
  return { raw, base32 }
}

/**
 * 生成 otpauth:// URI
 */
function buildOtpauthUri(secret: string, account: string, issuer = 'DotCMS'): string {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&digits=${TOTP_DIGITS}&period=${TOTP_PERIOD}&algorithm=${TOTP_ALGORITHM.toUpperCase()}`
}

// ===== Redis（存储待验证的密钥） =====

async function getRedis() {
  try {
    const { getRedisClient } = await import('./cache')
    const redis = getRedisClient()
    if (redis && redis.status === 'ready') return redis
  } catch { /* no-op */ }
  return null
}

// ===== 路由 =====

const setupSchema = z.object({ password: z.string().min(1) })
const verifySchema = z.object({ token: z.string().length(6, '验证码必须是 6 位数字') })
const disableSchema = z.object({ password: z.string().min(1), token: z.string().length(6) })

export const twoFactorRoutes = new Hono()
  // 初始化 2FA（生成密钥，暂不启用）
  .post('/setup', authGuard, zValidator('json', setupSchema), async (c) => {
    const user = c.get('user')
    const { password } = c.req.valid('json')

    // 验证密码
    const dbUser = await prisma.user.findFirst({ where: { id: user.id }, select: { password: true, username: true, twoFactorEnabled: true } })
    if (!dbUser) throw AppError.notFound('用户不存在')
    if (dbUser.twoFactorEnabled) throw AppError.badRequest('2FA 已启用')

    const bcrypt = await import('bcrypt')
    const valid = await bcrypt.compare(password, dbUser.password)
    if (!valid) throw AppError.unauthorized('密码错误')

    // 生成密钥
    const { raw, base32 } = generateSecret()
    const otpauthUri = buildOtpauthUri(base32, dbUser.username)

    // 临时存储到 Redis（10 分钟有效），等待用户验证后写入数据库
    const redis = await getRedis()
    if (redis) {
      await redis.setex(`2fa:pending:${user.id}`, 600, raw.toString('hex'))
    } else {
      // 无 Redis 降级：暂存到内存（仅开发环境）
      throw AppError.internal('2FA 服务需要 Redis 支持')
    }

    logger.info(`[2FA] 用户 ${user.id} 开始设置 2FA`)
    return c.json({
      code: 200,
      data: {
        secret: base32,
        otpauthUri,
        qrCodeUrl: `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(otpauthUri)}`,
      },
    })
  })

  // 验证并启用 2FA
  .post('/verify', authGuard, zValidator('json', verifySchema), async (c) => {
    const user = c.get('user')
    const { token } = c.req.valid('json')

    const redis = await getRedis()
    if (!redis) throw AppError.internal('2FA 服务不可用')

    // 获取待验证的密钥
    const hexKey = await redis.get(`2fa:pending:${user.id}`)
    if (!hexKey) throw AppError.badRequest('请先调用 /2fa/setup 生成密钥')

    const secret = Buffer.from(hexKey, 'hex')

    // 验证 TOTP
    if (!verifyTOTP(token, secret)) {
      throw AppError.badRequest('验证码错误，请重试')
    }

    // 启用 2FA，保存密钥到数据库
    await prisma.user.update({
      where: { id: user.id },
      data: {
        twoFactorEnabled: true,
        twoFactorSecret: hexKey,
      },
    })

    // 清理临时密钥
    await redis.del(`2fa:pending:${user.id}`)

    logger.info(`[2FA] 用户 ${user.id} 已启用 2FA`)
    return c.json({ code: 200, message: '2FA 已成功启用' })
  })

  // 关闭 2FA
  .post('/disable', authGuard, zValidator('json', disableSchema), async (c) => {
    const user = c.get('user')
    const { password, token } = c.req.valid('json')

    const dbUser = await prisma.user.findFirst({ where: { id: user.id }, select: { password: true, twoFactorEnabled: true, twoFactorSecret: true } })
    if (!dbUser || !dbUser.twoFactorEnabled) throw AppError.badRequest('2FA 未启用')

    // 验证密码
    const bcrypt = await import('bcrypt')
    const valid = await bcrypt.compare(password, dbUser.password)
    if (!valid) throw AppError.unauthorized('密码错误')

    // 验证 TOTP
    if (dbUser.twoFactorSecret) {
      const secret = Buffer.from(dbUser.twoFactorSecret, 'hex')
      if (!verifyTOTP(token, secret)) throw AppError.badRequest('验证码错误')
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { twoFactorEnabled: false, twoFactorSecret: null },
    })

    logger.info(`[2FA] 用户 ${user.id} 已关闭 2FA`)
    return c.json({ code: 200, message: '2FA 已关闭' })
  })

  // 查询 2FA 状态
  .get('/status', authGuard, async (c) => {
    const user = c.get('user')
    const dbUser = await prisma.user.findFirst({
      where: { id: user.id },
      select: { twoFactorEnabled: true },
    })
    return c.json({
      code: 200,
      data: { enabled: dbUser?.twoFactorEnabled ?? false },
    })
  })

// ===== 登录时 2FA 验证（供 auth 路由调用） =====

const loginVerifySchema = z.object({
  userId: ulidSchema,
  token: z.string().length(6),
  deviceFingerprint: z.string().min(1),
})

export const twoFactorLoginRoutes = new Hono()
  .post('/verify-login', zValidator('json', loginVerifySchema), async (c) => {
    const { userId, token, deviceFingerprint } = c.req.valid('json')

    const user = await prisma.user.findFirst({
      where: { id: userId },
      select: { id: true, username: true, roleId: true, status: true, twoFactorEnabled: true, twoFactorSecret: true },
    })

    if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) {
      throw AppError.badRequest('用户未启用 2FA')
    }
    if (user.status !== 1) throw AppError.forbidden('账号已被禁用')

    const secret = Buffer.from(user.twoFactorSecret, 'hex')
    if (!verifyTOTP(token, secret)) {
      throw AppError.badRequest('验证码错误')
    }

    // 签发 Token
    const { accessToken, refreshToken, refreshJti, refreshTtl } = generateToken(user, deviceFingerprint)
    await trackRefreshToken(refreshJti, user.id, refreshTtl, deviceFingerprint)

    setAuthCookies(c, accessToken, refreshToken)
    logger.info(`[2FA] 登录验证成功: ${user.username}`)

    return c.json({ code: 200, message: '登录成功' })
  })
