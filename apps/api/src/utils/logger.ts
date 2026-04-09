/**
 * 结构化日志
 *
 * 改进：
 *   - 生产环境 JSON 格式（适合日志收集系统）
 *   - 开发环境彩色 + 可读格式
 *   - 支持请求上下文注入（requestId、userId）
 *   - 慢查询/错误自动捕获 stack trace
 */
import winston from 'winston'

// 请求上下文存储（AsyncLocalStorage）
import { AsyncLocalStorage } from 'node:async_hooks'

interface LogContext {
  requestId?: string
  userId?: string
  ip?: string
}

export const logContext = new AsyncLocalStorage<LogContext>()

/**
 * 获取当前请求上下文
 */
function getContext(): LogContext {
  return logContext.getStore() ?? {}
}

/**
 * 自定义格式：注入请求上下文
 */
const contextFormat = winston.format((info) => {
  const ctx = getContext()
  if (ctx.requestId) info.requestId = ctx.requestId
  if (ctx.userId) info.userId = ctx.userId
  if (ctx.ip) info.ip = ctx.ip
  return info
})

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
    winston.format.errors({ stack: true }),
    contextFormat(),
    process.env.NODE_ENV === 'production'
      ? winston.format.json()
      : winston.format.combine(
          winston.format.colorize(),
          winston.format.printf(({ timestamp, level, message, requestId, userId, ...meta }) => {
            const ctx = requestId ? ` [${requestId.slice(0, 8)}]` : ''
            const user = userId ? ` (user:${userId})` : ''
            const extra = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : ''
            return `${timestamp} ${level}${ctx}${user} ${message}${extra}`
          }),
        ),
  ),
  transports: [new winston.transports.Console()],
})
