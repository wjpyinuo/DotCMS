/**
 * 反作弊中间件 — 针对抽奖等敏感接口
 *
 * 安全增强：
 *   - IP 提取与 rate-limit 中间件对齐，防伪造
 *   - 结合 IP + User-Agent 做 key，减少误伤
 *   - 定期清理过期条目防止内存泄漏
 */
import type { Context, Next } from "hono"
import { AppError } from "../utils/errors"

interface MemoryEntry {
  count: number
  resetAt: number
}

const ipRequests = new Map<string, MemoryEntry>()

// 定期清理过期条目
const cleanupTimer = setInterval(() => {
  const now = Date.now()
  for (const [key, val] of ipRequests) {
    if (now > val.resetAt) ipRequests.delete(key)
  }
}, 60_000)
cleanupTimer.unref()

/**
 * 从请求中提取真实客户端 IP
 * 与 rate-limit 中间件保持一致的安全策略
 */
function getClientIp(c: Context): string {
  const trustProxy = process.env.TRUST_PROXY === "1"

  if (trustProxy) {
    const forwarded = c.req.header("x-forwarded-for")
    if (forwarded) {
      const firstIp = forwarded.split(",")[0].trim()
      if (/^[\d.:a-fA-F]+$/.test(firstIp)) {
        return firstIp
      }
    }
    const realIp = c.req.header("x-real-ip")
    if (realIp && /^[\d.:a-fA-F]+$/.test(realIp)) {
      return realIp
    }
  }

  const cfIp = c.req.header("cf-connecting-ip")
  if (cfIp && /^[\d.:a-fA-F]+$/.test(cfIp)) {
    return cfIp
  }

  return "unknown"
}

/**
 * 生成请求指纹 key：IP + User-Agent 哈希
 * 减少同 NAT 下不同用户的误伤
 */
function getRequestKey(c: Context): string {
  const ip = getClientIp(c)
  const ua = c.req.header("user-agent") || ""
  // 用 UA 前 32 字符作为区分，避免完整 UA 过长
  return `${ip}:${ua.slice(0, 32)}`
}

export function antiCheat(windowMs = 60000, maxPerIp = 5) {
  return async (c: Context, next: Next) => {
    const key = getRequestKey(c)
    const now = Date.now()
    const entry = ipRequests.get(key)

    if (!entry || now > entry.resetAt) {
      ipRequests.set(key, { count: 1, resetAt: now + windowMs })
    } else {
      entry.count++
      if (entry.count > maxPerIp) throw AppError.tooManyRequests("操作过于频繁")
    }

    await next()
  }
}

