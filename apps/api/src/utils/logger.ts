/**
 * 结构化日志 — Pino
 *
 * 替换 Winston 为 Pino：
 *   - 性能提升 ~5-10x（Pino 是最快的 Node.js 日志库）
 *   - 原生 JSON 输出（直接对接 Loki/ELK/Datadog）
 *   - 开发环境使用 pino-pretty 可读格式
 *   - 保持 AsyncLocalStorage 请求上下文注入
 *   - 保持 logger.info/error/warn/debug/warn API 兼容
 */
import { AsyncLocalStorage } from 'node:async_hooks'
import pino from 'pino'

interface LogContext {
  requestId?: string
  userId?: string
  ip?: string
  traceId?: string
  spanId?: string
}

export const logContext = new AsyncLocalStorage<LogContext>()

/**
 * 创建 Pino 实例
 *
 * 生产环境：纯 JSON，适合管道传输
 * 开发环境：pino-pretty 彩色输出
 */
function createLogger() {
  const isProd = process.env.NODE_ENV === 'production'
  const level = process.env.LOG_LEVEL || 'info'

  if (isProd) {
    return pino({
      level,
      // 生产环境：结构化 JSON，含时间戳
      formatters: {
        level(label) {
          return { level: label }
        },
      },
      timestamp: pino.stdTimeFunctions.isoTime,
      // 错误序列化
      serializers: {
        err: pino.stdSerializers.err,
        error: pino.stdSerializers.err,
      },
    })
  }

  // 开发环境：pino-pretty（如果安装了的话）
  return pino({
    level,
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:HH:MM:ss.l',
        ignore: 'pid,hostname',
        singleLine: true,
      },
    },
  })
}

const baseLogger = createLogger()

/**
 * 注入请求上下文的 logger 包装
 * 自动注入 requestId + traceId + spanId + userId + ip
 */
function withContext() {
  const ctx = logContext.getStore() ?? {}
  return baseLogger.child({
    ...(ctx.requestId && { requestId: ctx.requestId.slice(0, 8) }),
    ...(ctx.traceId && { traceId: ctx.traceId.slice(0, 16) }),
    ...(ctx.spanId && { spanId: ctx.spanId.slice(0, 8) }),
    ...(ctx.userId && { userId: ctx.userId }),
    ...(ctx.ip && { ip: ctx.ip }),
  })
}

/**
 * 全局 logger — 保持与 Winston 相同的 API
 *
 * 每次调用时动态获取请求上下文（异步安全）
 */
export const logger = {
  info(msg: string, ...args: unknown[]) {
    const child = withContext()
    if (args.length === 0) {
      child.info(msg)
    } else if (args.length === 1 && typeof args[0] === 'object') {
      child.info(args[0] as Record<string, unknown>, msg)
    } else {
      child.info({ data: args }, msg)
    }
  },

  warn(msg: string, ...args: unknown[]) {
    const child = withContext()
    if (args.length === 0) {
      child.warn(msg)
    } else if (args.length === 1 && typeof args[0] === 'object') {
      child.warn(args[0] as Record<string, unknown>, msg)
    } else {
      child.warn({ data: args }, msg)
    }
  },

  error(msg: string, ...args: unknown[]) {
    const child = withContext()
    if (args.length === 0) {
      child.error(msg)
    } else if (args.length === 1 && args[0] instanceof Error) {
      child.error({ err: args[0] }, msg)
    } else if (args.length === 1 && typeof args[0] === 'object') {
      child.error(args[0] as Record<string, unknown>, msg)
    } else {
      child.error({ data: args }, msg)
    }
  },

  debug(msg: string, ...args: unknown[]) {
    const child = withContext()
    if (args.length === 0) {
      child.debug(msg)
    } else if (args.length === 1 && typeof args[0] === 'object') {
      child.debug(args[0] as Record<string, unknown>, msg)
    } else {
      child.debug({ data: args }, msg)
    }
  },

  /** 获取底层 Pino 实例（高级用法） */
  raw: baseLogger,
}
