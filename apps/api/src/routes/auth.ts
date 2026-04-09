/**
 * 认证路由
 *
 * 安全增强：
 *   - Token 仅通过 httpOnly cookie 传输，响应体不再暴露 JWT
 *   - 登出端点清除 cookie 并吊销当前 token
 *   - 支持 cookie 模式的 refresh（无需 body 中传递 refreshToken）
 *   - 账户级登录失败锁定（5 次/10 分钟，锁定 15 分钟）
 */
import { Hono } from "hono"
import { zValidator } from "@hono/zod-validator"
import bcrypt from "bcrypt"
import jwt from "jsonwebtoken"
import { loginSchema, registerSchema } from "@dotcms/shared/schemas"
import { authGuard, generateToken, setAuthCookies, clearAuthCookies, getCookie, getSecret, blacklistToken } from "../middleware/auth"
import { strictRateLimiter } from "../middleware/rate-limit"
import { AppError } from "../utils/errors"
import { prisma } from "@dotcms/db"
import { getRedisClient } from "../services/cache"
import type { ApiResponse, LoginResponse } from "@dotcms/shared"

// ==================== 账户级登录锁定 ====================

const LOGIN_LOCK_PREFIX = 'auth:login-lock:'
const LOGIN_ATTEMPT_PREFIX = 'auth:login-attempt:'
const MAX_LOGIN_ATTEMPTS = 5       // 最大失败次数
const LOCK_WINDOW_SEC = 600        // 统计窗口：10 分钟
const LOCK_DURATION_SEC = 900      // 锁定时长：15 分钟

/** 内存降级：登录失败计数 */
const memoryAttempts = new Map<string, { count: number; expires: number }>()

/**
 * 检查账户是否被锁定
 */
async function isAccountLocked(username: string): Promise<boolean> {
  try {
    const redis = getRedisClient()
    if (redis) {
      return (await redis.exists(`${LOGIN_LOCK_PREFIX}${username}`)) === 1
    }
  } catch { /* fallback */ }

  const entry = memoryAttempts.get(`${LOGIN_LOCK_PREFIX}${username}`)
  return !!entry && Date.now() < entry.expires
}

/**
 * 记录一次登录失败，达到阈值则锁定
 */
async function recordLoginFailure(username: string): Promise<{ locked: boolean; remaining: number }> {
  try {
    const redis = getRedisClient()
    if (redis) {
      const key = `${LOGIN_ATTEMPT_PREFIX}${username}`
      const count = await redis.incr(key)
      if (count === 1) await redis.expire(key, LOCK_WINDOW_SEC)

      if (count >= MAX_LOGIN_ATTEMPTS) {
        // 锁定账户
        await redis.setex(`${LOGIN_LOCK_PREFIX}${username}`, LOCK_DURATION_SEC, '1')
        // 清除计数
        await redis.del(key)
        return { locked: true, remaining: 0 }
      }
      return { locked: false, remaining: MAX_LOGIN_ATTEMPTS - count }
    }
  } catch { /* fallback */ }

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
    memoryAttempts.set(`${LOGIN_LOCK_PREFIX}${username}`, {
      count: 1,
      expires: now + LOCK_DURATION_SEC * 1000,
    })
    memoryAttempts.delete(key)
    return { locked: true, remaining: 0 }
  }
  return { locked: false, remaining: MAX_LOGIN_ATTEMPTS - entry.count }
}

/**
 * 清除登录失败计数（登录成功时调用）
 */
async function clearLoginAttempts(username: string): Promise<void> {
  try {
    const redis = getRedisClient()
    if (redis) {
      await redis.del(`${LOGIN_ATTEMPT_PREFIX}${username}`)
      return
    }
  } catch { /* fallback */ }
  memoryAttempts.delete(`${LOGIN_ATTEMPT_PREFIX}${username}`)
}

export const authRoutes = new Hono()
  .post("/login", strictRateLimiter(), zValidator("json", loginSchema), async (c) => {
    const { username, password } = c.req.valid("json")

    // 检查账户是否被锁定
    if (await isAccountLocked(username)) {
      throw AppError.tooManyRequests("登录失败次数过多，账户已临时锁定 15 分钟")
    }

    const user = await prisma.user.findUnique({ where: { username } })
    if (!user) {
      const result = await recordLoginFailure(username)
      if (result.locked) throw AppError.tooManyRequests("登录失败次数过多，账户已临时锁定 15 分钟")
      throw AppError.unauthorized("用户名或密码错误")
    }

    const valid = await bcrypt.compare(password, user.password)
    if (!valid) {
      const result = await recordLoginFailure(username)
      if (result.locked) throw AppError.tooManyRequests("登录失败次数过多，账户已临时锁定 15 分钟")
      throw AppError.unauthorized("用户名或密码错误")
    }

    if (user.status !== 1) throw AppError.forbidden("账号已被禁用")

    // 登录成功：清除失败计数
    await clearLoginAttempts(username)

    // Token 仅通过 httpOnly cookie 传输，响应体不暴露 JWT（防 XSS 窃取）
    const tokens = generateToken(user)
    setAuthCookies(c, tokens.accessToken, tokens.refreshToken)

    return c.json<ApiResponse<LoginResponse>>({
      code: 200,
      message: "登录成功",
      data: { user: { id: user.id, username: user.username, nickname: user.nickname, email: user.email, roleId: user.roleId, status: user.status } },
    })
  })

  .post("/register", strictRateLimiter(), zValidator("json", registerSchema), async (c) => {
    const body = c.req.valid("json")

    const exists = await prisma.user.findFirst({
      where: { OR: [{ username: body.username }, ...(body.email ? [{ email: body.email }] : [])] },
    })
    if (exists) throw AppError.conflict("用户名或邮箱已存在")

    // 获取默认会员角色，若不存在则自动创建
    let defaultRole = await prisma.role.findUnique({ where: { slug: "member" } })
    if (!defaultRole) {
      defaultRole = await prisma.role.create({
        data: { name: "普通会员", slug: "member", permissions: "[]" },
      })
    }

    const hashed = await bcrypt.hash(body.password, 12)
    const user = await prisma.user.create({
      data: {
        username: body.username,
        password: hashed,
        nickname: body.nickname,
        email: body.email ?? "",
        phone: body.phone ?? "",
        roleId: defaultRole.id,
      },
    })

    // Token 仅通过 httpOnly cookie 传输，响应体不暴露 JWT
    const tokens = generateToken(user)
    setAuthCookies(c, tokens.accessToken, tokens.refreshToken)

    return c.json<ApiResponse<LoginResponse>>({
      code: 201,
      message: "注册成功",
      data: { user: { id: user.id, username: user.username, nickname: user.nickname, email: user.email, roleId: user.roleId, status: user.status } },
    }, 201)
  })

  .post("/logout", async (c) => {
    // 吊销当前 access token（从 cookie 中提取）
    try {
      const accessToken = getCookie(c, 'access_token')
      if (accessToken) {
        const decoded = jwt.verify(accessToken, getSecret(), { issuer: 'dotcms' }) as { jti?: string; exp?: number }
        if (decoded.jti && decoded.exp) {
          const ttl = decoded.exp - Math.floor(Date.now() / 1000)
          if (ttl > 0) await blacklistToken(decoded.jti, ttl)
        }
      }
    } catch { /* token 无效或已过期，无需处理 */ }

    clearAuthCookies(c)
    return c.json({ code: 200, message: "已退出登录" })
  })

  .get("/me", authGuard, async (c) => {
    const payload = c.get("user")

    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      select: { id: true, username: true, nickname: true, email: true, phone: true, avatar: true, roleId: true, status: true, createdAt: true, updatedAt: true },
    })
    if (!user) throw AppError.notFound("用户不存在")

    return c.json({ code: 200, data: user })
  })

  .post("/refresh", async (c) => {
    // 支持两种来源：body JSON 或 httpOnly cookie
    let refreshToken: string | undefined
    try {
      const body = await c.req.json()
      refreshToken = body.refreshToken
    } catch { /* body 为空，尝试 cookie */ }
    if (!refreshToken) {
      refreshToken = getCookie(c, "refresh_token") ?? undefined
    }
    if (!refreshToken) throw AppError.badRequest("缺少 refreshToken")

    try {
      const decoded = jwt.verify(refreshToken, getSecret(), { issuer: "dotcms" }) as { id: string; type: string }
      if (decoded.type !== "refresh") throw AppError.badRequest("请使用 Refresh Token")

      const user = await prisma.user.findUnique({
        where: { id: decoded.id },
        select: { id: true, username: true, roleId: true, status: true },
      })
      if (!user || user.status !== 1) throw AppError.unauthorized("用户不存在或已禁用")

      const tokens = generateToken(user)

      // Token 仅通过 httpOnly cookie 传输
      setAuthCookies(c, tokens.accessToken, tokens.refreshToken)

      return c.json({ code: 200, message: "刷新成功" })
    } catch (err) {
      if (err instanceof AppError) throw err
      throw AppError.unauthorized("无效的 Refresh Token")
    }
  })
