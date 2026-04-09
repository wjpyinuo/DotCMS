/**
 * CSRF 防护 — Double Submit Cookie
 *
 * 流程：
 *   1. 客户端 GET /api/csrf-token → 获取 token（JSON body）+ 设置 csrf_token cookie（HttpOnly）
 *   2. 客户端后续请求携带 X-CSRF-Token header（从 JSON 读取）+ csrf_token cookie（自动携带）
 *   3. 中间件比对两者是否一致
 */
import type { Context, Next } from "hono"
import crypto from "node:crypto"

/**
 * 从 Cookie header 中提取指定值
 */
function getCookie(c: Context, name: string): string | null {
  const cookies = c.req.header("cookie") || ""
  const match = cookies.match(new RegExp(`${name}=([^;]+)`))
  return match ? match[1] : null
}

export function csrfGuard() {
  return async (c: Context, next: Next) => {
    // 跳过安全方法（GET/HEAD/OPTIONS 不修改状态）
    if (["GET", "HEAD", "OPTIONS"].includes(c.req.method)) return next()

    const token = c.req.header("x-csrf-token") || c.req.header("x-xsrf-token")
    const cookie = getCookie(c, "csrf_token")

    if (!token || !cookie || token !== cookie) {
      return c.json({ code: 403, message: "CSRF 验证失败" }, 403)
    }

    await next()
  }
}

export function csrfTokenEndpoint() {
  return (c: Context) => {
    const token = crypto.randomBytes(32).toString("hex")
    const isProduction = process.env.NODE_ENV === "production"
    const secureFlag = isProduction ? "; Secure" : ""
    // HttpOnly 防止 XSS 读取 cookie，SameSite=Strict 防止跨站携带
    c.header("Set-Cookie", `csrf_token=${token}; Path=/; SameSite=Strict; HttpOnly${secureFlag}`)
    return c.json({ code: 200, data: { token } })
  }
}

