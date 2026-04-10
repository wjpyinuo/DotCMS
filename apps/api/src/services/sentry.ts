import type { Context } from "hono"
/**
 * Sentry 错误追踪（E5）
 *
 * 初始化 Sentry，提供手动上报工具。
 * 必须在所有其他 import 之前加载（tracing.ts 之后）。
 *
 * 环境变量:
 *   SENTRY_DSN — Sentry DSN，未设置则不启用
 *   SENTRY_TRACES_SAMPLE_RATE — 性能采样率（默认 0.1 = 10%）
 *   SENTRY_ENVIRONMENT — 环境名（默认 NODE_ENV）
 *
 * 用法:
 *   import { captureException, captureMessage, withSentry } from './services/sentry'
 *   captureException(err, { userId: 'xxx' })
 *   captureMessage('重要事件', 'info')
 */
import * as Sentry from '@sentry/node'

let initialized = false

/**
 * 初始化 Sentry（在 bootstrap 中调用一次）
 */
export function initSentry(): void {
  const dsn = process.env.SENTRY_DSN
  if (!dsn) return

  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
    tracesSampleRate: parseFloat(process.env.SENTRY_TRACES_SAMPLE_RATE || '0.1'),
    // 仅在生产环境发送事件
    enabled: process.env.NODE_ENV === 'production',
    // 排除已知的非错误
    ignoreErrors: [
      'AbortError',
      'UNAUTHORIZED',
      'TOO_MANY_REQUESTS',
    ],
    // PII 脱敏
    sendDefaultPii: false,
    // 集成
    integrations: [
      Sentry.httpIntegration(),
      Sentry.prismaIntegration(),
    ],
  })

  initialized = true
}

/**
 * 手动捕获异常
 */
export function captureException(error: Error, context?: Record<string, unknown>): string | undefined {
  if (!initialized) return undefined
  return Sentry.captureException(error, context ? { extra: context } : undefined)
}

/**
 * 手动捕获消息
 */
export function captureMessage(message: string, level: Sentry.SeverityLevel = 'info'): string | undefined {
  if (!initialized) return undefined
  return Sentry.captureMessage(message, level)
}

/**
 * 设置用户上下文
 */
export function setUser(user: { id: string; username?: string; email?: string } | null): void {
  if (!initialized) return
  Sentry.setUser(user ? { id: user.id, username: user.username, email: user.email } : null)
}

/**
 * 添加面包屑
 */
export function addBreadcrumb(message: string, category?: string, data?: Record<string, unknown>): void {
  if (!initialized) return
  Sentry.addBreadcrumb({ message, category: category || 'custom', data, timestamp: Date.now() / 1000 })
}

/**
 * Hono 中间件：自动捕获未处理异常 + 性能追踪
 */
export function sentryMiddleware() {
  return async (c: Context, next: () => Promise<void>) => {
    if (!initialized) return next()

    // 设置请求上下文
    Sentry.setContext('request', {
      method: c.req.method,
      url: c.req.url,
      headers: {
        'user-agent': c.req.header('user-agent'),
        'x-request-id': c.req.header('x-request-id'),
      },
    })

    try {
      await next()
    } catch (err) {
      if (err instanceof Error) {
        Sentry.captureException(err)
      }
      throw err // 重新抛出，让 Hono 错误处理器处理
    }
  }
}

export { Sentry }
