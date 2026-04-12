/**
 * 2FA 路由 — 双因素认证
 *
 * POST /api/v1/2fa/setup         — 生成 TOTP 密钥 + QR 码
 * POST /api/v1/2fa/verify        — 验证并启用 2FA
 * POST /api/v1/2fa/disable       — 关闭 2FA（需密码 + 验证码）
 * GET  /api/v1/2fa/status        — 查询 2FA 状态
 * POST /api/v1/2fa/verify-login  — 登录时 2FA 验证
 */
import { Hono } from 'hono'
import { twoFactorRoutes, twoFactorLoginRoutes } from '../../services/two-factor'

export const twoFactorApiRoutes = new Hono()
  .route('/', twoFactorRoutes)
  .route('/', twoFactorLoginRoutes)
