/**
 * Auth Cookie 服务 — 管理认证 Cookie 的设置/清除
 *
 * 从 middleware/auth.ts 抽取，职责单一：
 * - Cookie 属性配置（Secure, SameSite, Max-Age）
 * - 设置认证 Cookie（Access + Refresh）
 * - 清除认证 Cookie
 * - 从请求中提取 Cookie 值
 * - 设备指纹计算
 */
import type { Context } from 'hono'
import crypto from 'node:crypto'

// ==================== Cookie 属性 ====================

function getCookieAttrs() {
  const isProd = process.env.NODE_ENV === 'production'
  return {
    secure: isProd ? 'Secure; ' : '',
    sameSite: 'SameSite=Strict',
    partitioned: isProd ? 'Partitioned; ' : '',
  }
}

/**
 * 解析过期时间字符串为秒数
 * 支持格式: "5m", "15m", "7d", "1h", "30s"
 */
export function parseExpiry(expr: string): number {
  const match = expr.match(/^(\d+)([smhd])$/)
  if (!match) return 900
  const value = parseInt(match[1], 10)
  switch (match[2]) {
    case 's': return value
    case 'm': return value * 60
    case 'h': return value * 3600
    case 'd': return value * 86400
    default: return 900
  }
}

// ==================== Cookie 读写 ====================

export function getCookie(c: Context, name: string): string | null {
  const cookieHeader = c.req.header('Cookie')
  if (!cookieHeader) return null
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : null
}

export function extractAccessToken(c: Context): string | null {
  const auth = c.req.header('Authorization')
  if (auth?.startsWith('Bearer ')) return auth.slice(7)
  return getCookie(c, 'access_token')
}

export function setAuthCookies(c: Context, accessToken: string, refreshToken: string) {
  const { secure, sameSite, partitioned } = getCookieAttrs()
  const accessMaxAge = parseExpiry(process.env.JWT_EXPIRES || '5m')
  const refreshMaxAge = parseExpiry(process.env.JWT_REFRESH_EXPIRES || '7d')

  c.header('Set-Cookie', [
    `access_token=${accessToken}; HttpOnly; ${secure}${sameSite}; ${partitioned}Path=/; Max-Age=${accessMaxAge}`,
    `refresh_token=${refreshToken}; HttpOnly; ${secure}${sameSite}; ${partitioned}Path=/api/auth; Max-Age=${refreshMaxAge}`,
  ].join(', '))
}

export function clearAuthCookies(c: Context) {
  const { secure, sameSite, partitioned } = getCookieAttrs()

  c.header('Set-Cookie', [
    `access_token=; HttpOnly; ${secure}${sameSite}; ${partitioned}Path=/; Max-Age=0`,
    `refresh_token=; HttpOnly; ${secure}${sameSite}; ${partitioned}Path=/api/auth; Max-Age=0`,
  ].join(', '))
}

// ==================== 设备指纹 ====================

/**
 * 生成设备指纹（S2 安全加固）
 * 基于 User-Agent + Accept-Language + Accept-Encoding 哈希
 */
export function generateDeviceFingerprint(c: Context, secret: string): string {
  const ua = c.req.header('user-agent') || ''
  const lang = c.req.header('accept-language') || ''
  const encoding = c.req.header('accept-encoding') || ''
  const raw = `${ua}|${lang}|${encoding}`
  return crypto.createHmac('sha256', secret).update(raw).digest('hex').slice(0, 16)
}
