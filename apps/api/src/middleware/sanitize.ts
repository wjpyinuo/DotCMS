/**
 * XSS 输入检测中间件
 *
 * 注意：Hono 中 request body 只能读取一次，不能在中间件中预先读取再放回。
 * 因此本中间件采用"检测 + 拦截"策略：
 *   - 对 query/header 参数做实时 XSS 检测
 *   - body 的安全校验交给 Zod schema + 路由层处理
 *   - 提供 detectXSS() 工具函数供路由层按需调用
 */
import type { Context, Next } from 'hono'
import { AppError } from '../utils/errors'

const XSS_PATTERNS: RegExp[] = [
  /<script[\s>]/i,
  /<\/script>/i,
  /javascript\s*:/i,
  /on\w+\s*=/i,
  /<iframe/i,
  /<object/i,
  /<embed/i,
  /<link/i,
  /<meta/i,
  /data\s*:\s*text\/html/i,
  /vbscript\s*:/i,
  /expression\s*\(/i,
  /url\s*\(\s*['"]?\s*javascript:/i,
]

/**
 * 检测字符串是否包含 XSS 攻击特征
 */
export function detectXSS(input: string): boolean {
  return XSS_PATTERNS.some(p => p.test(input))
}

/**
 * 递归检测对象中所有字符串值
 */
function detectXSSInObject(obj: Record<string, unknown>): string | null {
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string' && detectXSS(value)) {
      return key
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const hit = detectXSSInObject(value as Record<string, unknown>)
      if (hit) return `${key}.${hit}`
    }
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) {
        if (typeof value[i] === 'string' && detectXSS(value[i])) {
          return `${key}[${i}]`
        }
      }
    }
  }
  return null
}

/**
 * XSS 检测中间件
 * 扫描 query 参数和 header 中的可疑内容
 */
export async function sanitizeInput(c: Context, next: Next) {
  if (!c.req.path.startsWith('/api/')) {
    return next()
  }

  // 检测 query 参数
  const queryEntries = c.req.query()
  for (const [key, value] of Object.entries(queryEntries)) {
    if (value && detectXSS(value)) {
      throw AppError.badRequest(`请求参数 "${key}" 包含不安全内容`)
    }
  }

  // 检测 header 中可能被注入的字段
  const referer = c.req.header('referer') || ''
  if (referer && detectXSS(referer)) {
    throw AppError.badRequest('请求头包含不安全内容')
  }

  await next()
}
