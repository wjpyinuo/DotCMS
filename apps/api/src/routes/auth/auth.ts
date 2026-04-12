/**
 * 认证路由 — HTTP 适配层（A3: 已解耦）
 *
 * Cookie 操作通过 auth-cookies 服务，不再依赖 middleware/auth.ts。
 * 业务逻辑全部在 AuthService 中。
 */
import { Hono } from "hono"
import { zValidator } from "@hono/zod-validator"
import { loginSchema, registerSchema } from "@dotcms/shared/schemas"
import { authGuard, getSecret } from "../../middleware/auth"
import { setAuthCookies, clearAuthCookies, getCookie, generateDeviceFingerprint } from "../../services/auth-cookies"
import { strictRateLimiter } from "../../middleware/rate-limit"
import { isAccountLocked, recordFailedAttempt, clearFailedAttempts, isIpLocked, recordIpFailure } from "../../services/account-lockout"
import { getService } from '../../container-setup'
const authService = getService('authService')
import { AppError } from "../../utils/errors"
import type { ApiResponse, LoginResponse } from "@dotcms/shared"

/** 从请求中提取客户端 IP */
function getClientIp(c: Parameters<Parameters<typeof authRoutes.post>[2]>[0]): string {
  return c.req.header('x-forwarded-for')?.split(',')[0]?.trim()
    || c.req.header('x-real-ip')
    || c.req.header('cf-connecting-ip')
    || 'unknown'
}

export const authRoutes = new Hono()
  .post("/login", strictRateLimiter(), zValidator("json", loginSchema), async (c) => {
    const input = c.req.valid("json")
    const ip = getClientIp(c)

    // 检查 IP 级锁定
    const ipLock = await isIpLocked(ip)
    if (ipLock.locked) {
      const minutes = Math.ceil(ipLock.remainingSeconds / 60)
      throw AppError.tooManyRequests(`IP 请求过于频繁，请 ${minutes} 分钟后再试`)
    }

    // 检查账户级锁定
    const accountLock = await isAccountLocked(input.username)
    if (accountLock.locked) {
      const minutes = Math.ceil(accountLock.remainingSeconds / 60)
      throw AppError.tooManyRequests(`账户已锁定，请 ${minutes} 分钟后再试`)
    }

    try {
      const fp = generateDeviceFingerprint(c, getSecret())
      const { user, tokens } = await authService.login(input, fp)
      // 登录成功 → 清零失败计数
      await clearFailedAttempts(input.username)
      setAuthCookies(c, tokens.accessToken, tokens.refreshToken)

      return c.json<ApiResponse<LoginResponse>>({
        code: 200,
        message: "登录成功",
        data: { user },
      })
    } catch (err) {
      // 登录失败 → 记录失败计数
      await recordFailedAttempt(input.username)
      await recordIpFailure(ip)
      throw err
    }
  })

  .post("/register", strictRateLimiter(), zValidator("json", registerSchema), async (c) => {
    const input = c.req.valid("json")
    const fp = generateDeviceFingerprint(c, getSecret())
    const { user, tokens } = await authService.register(input, fp)

    setAuthCookies(c, tokens.accessToken, tokens.refreshToken)

    return c.json<ApiResponse<LoginResponse>>({
      code: 201,
      message: "注册成功",
      data: { user },
    }, 201)
  })

  .post("/logout", async (c) => {
    const accessToken = getCookie(c, "access_token")
    const refreshToken = getCookie(c, "refresh_token")
    await authService.logout(accessToken, refreshToken)

    clearAuthCookies(c)
    return c.json({ code: 200, message: "已退出登录" })
  })

  .get("/me", authGuard, async (c) => {
    const payload = c.get("user")
    const user = await authService.getMe(payload.id)

    return c.json({ code: 200, data: user })
  })

  .post("/refresh", async (c) => {
    let refreshToken: string | undefined
    try {
      const body = await c.req.json()
      refreshToken = body.refreshToken
    } catch { /* body 为空，尝试 cookie */ }
    if (!refreshToken) {
      refreshToken = getCookie(c, "refresh_token") ?? undefined
    }
    if (!refreshToken) throw AppError.badRequest("缺少 refreshToken")

    const fp = generateDeviceFingerprint(c, getSecret())
    const tokens = await authService.refresh(refreshToken, fp)
    setAuthCookies(c, tokens.accessToken, tokens.refreshToken)

    return c.json({ code: 200, message: "刷新成功" })
  })
