/**
 * 请求校验中间件 — 便捷封装
 */
import type { Context, Next } from 'hono'
import { z } from 'zod'

export function validateBody(schema: z.ZodSchema) {
  return async (c: Context, next: Next) => {
    const body = await c.req.json().catch(() => null)
    if (!body) return c.json({ code: 400, message: '请求体为空' }, 400)

    const result = schema.safeParse(body)
    if (!result.success) {
      return c.json({ code: 400, message: '参数校验失败', errors: result.error.issues }, 400)
    }
    await next()
  }
}

export function validateQuery(schema: z.ZodSchema) {
  return async (c: Context, next: Next) => {
    const query = Object.fromEntries(new URL(c.req.url).searchParams)
    const result = schema.safeParse(query)
    if (!result.success) {
      return c.json({ code: 400, message: '查询参数校验失败', errors: result.error.issues }, 400)
    }
    await next()
  }
}
