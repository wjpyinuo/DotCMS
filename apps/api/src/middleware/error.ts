/**
 * 全局错误处理中间件
 */
import type { ErrorHandler } from 'hono'
import { AppError } from '../utils/errors'
import { logger } from '../utils/logger'

export const errorHandler: ErrorHandler = (err, c) => {
  if (err instanceof AppError) {
    return c.json(
      { code: err.statusCode, message: err.message, error: err.code },
      err.statusCode as any,
    )
  }

  // Zod 校验错误
  if (err.name === 'ZodError') {
    return c.json(
      { code: 400, message: '参数校验失败', errors: (err as any).issues },
      400,
    )
  }

  logger.error('Unhandled error:', err)
  return c.json(
    { code: 500, message: process.env.NODE_ENV === 'production' ? '服务器内部错误' : err.message },
    500,
  )
}
