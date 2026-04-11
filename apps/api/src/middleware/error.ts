/**
 * 全局错误处理中间件
 *
 * 改进：
 *   - 错误响应携带 requestId 便于排查
 *   - 生产环境隐藏内部错误详情
 *   - Zod 校验错误格式化为用户友好信息
 *   - 记录请求路径和方法
 *   - 错误消息根据 Accept-Language 返回对应语言
 */
import type { ErrorHandler, ContentfulStatusCode } from 'hono'
import { ZodError } from 'zod'
import { AppError } from '../utils/errors'
import { ErrorCode } from '../utils/error-codes'
import { logger } from '../utils/logger'
import { resolveLocale } from '../i18n/messages'
import { captureException } from '../services/monitoring'
import { captureException as sentryCapture } from '../services/sentry'

/** Prisma 错误结构 */
interface PrismaError extends Error {
  code: string
}

export const errorHandler: ErrorHandler = (err, c) => {
  const requestId = c.get('requestId') || c.req.header('x-request-id') || undefined
  const locale = resolveLocale(c.req.header('accept-language'), c.req.query('lang'))

  // 业务错误
  if (err instanceof AppError) {
    const localizedMessage = err.toLocalizedMessage(locale)
    logger.warn(`[${err.statusCode}] ${c.req.method} ${c.req.path} — ${err.message}`)
    return c.json(
      {
        code: err.statusCode,
        message: localizedMessage,
        error: err.errorCode,
        ...(requestId ? { requestId } : {}),
      },
      err.statusCode as ContentfulStatusCode,
    )
  }

  // Zod 校验错误
  if (err instanceof ZodError) {
    const issues = err.issues.map((i) => ({
      field: i.path?.join('.') || '(root)',
      message: i.message,
    }))
    return c.json(
      {
        code: 400,
        error: ErrorCode.VALIDATION_FAILED,
        message: '参数校验失败',
        errors: issues,
        ...(requestId ? { requestId } : {}),
      },
      400,
    )
  }

  // Prisma 错误
  const prismaErr = err as PrismaError
  if (prismaErr.code?.startsWith('P')) {
    if (prismaErr.code === 'P2002') {
      return c.json(
        {
          code: 409,
          error: ErrorCode.CONFLICT,
          message: '数据已存在（唯一约束冲突）',
          ...(requestId ? { requestId } : {}),
        },
        409,
      )
    }
    if (prismaErr.code === 'P2025') {
      return c.json(
        { code: 404, error: ErrorCode.NOT_FOUND, message: '资源不存在', ...(requestId ? { requestId } : {}) },
        404,
      )
    }
    logger.error(`[Prisma:${prismaErr.code}] ${c.req.method} ${c.req.path}:`, prismaErr.message)
    return c.json(
      {
        code: 500,
        error: ErrorCode.INTERNAL_ERROR,
        message: '数据库操作失败',
        ...(requestId ? { requestId } : {}),
      },
      500,
    )
  }

  // 未知错误
  logger.error(`Unhandled error ${c.req.method} ${c.req.path}:`, err)
  const errorObj = err instanceof Error ? err : new Error(String(err))
  captureException(errorObj, {
    method: c.req.method,
    path: c.req.path,
    requestId,
  })
  sentryCapture(errorObj)
  return c.json(
    {
      code: 500,
      error: ErrorCode.INTERNAL_ERROR,
      message: process.env.NODE_ENV === 'production' ? '服务器内部错误' : err.message,
      ...(requestId ? { requestId } : {}),
    },
    500,
  )
}
