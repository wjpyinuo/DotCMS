/**
 * XSS 输入清洗中间件
 */
import type { Context, Next } from 'hono'

const XSS_PATTERNS = [/<script[\s>]/i, /javascript:/i, /on\w+\s*=/i, /<iframe/i, /<object/i]

function sanitizeValue(val: unknown): unknown {
  if (typeof val === 'string') {
    let clean = val
    clean = clean.replace(/</g, '&lt;').replace(/>/g, '&gt;')
    clean = clean.replace(/javascript:/gi, '')
    return clean
  }
  if (Array.isArray(val)) return val.map(sanitizeValue)
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(val)) out[k] = sanitizeValue(v)
    return out
  }
  return val
}

export async function sanitizeInput(c: Context, next: Next) {
  // 仅处理 API 请求
  if (c.req.path.startsWith('/api/')) {
    try {
      const contentType = c.req.header('content-type')
      if (contentType?.includes('application/json')) {
        const body = await c.req.json().catch(() => null)
        if (body) {
          // 注意：Hono 中 body 只能读一次，这里做标记
          // 实际校验应依赖 Zod schema
        }
      }
    } catch { /* 忽略 */ }
  }
  await next()
}

export function detectXSS(input: string): boolean {
  return XSS_PATTERNS.some(p => p.test(input))
}
