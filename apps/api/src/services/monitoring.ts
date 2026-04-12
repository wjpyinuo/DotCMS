/**
 * 监控服务 — Sentry 错误追踪（可选）
 *
 * 仅在 SENTRY_DSN 环境变量设置时启用
 * 无依赖时静默跳过，不影响正常运行
 */
import { logger } from '../utils/logger'

let sentryInitialized = false

/**
 * 初始化 Sentry（如果配置了 SENTRY_DSN）
 */
export async function initSentry(): Promise<void> {
  const dsn = process.env.SENTRY_DSN
  if (!dsn) {
    logger.info('[Sentry] 未配置 SENTRY_DSN，跳过错误追踪')
    return
  }

  try {
    const Sentry = await import('@sentry/node')
    Sentry.init({
      dsn,
      environment: process.env.NODE_ENV || 'development',
      tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
      integrations: [
        Sentry.httpIntegration(),
        Sentry.prismaIntegration(),
      ],
    })
    sentryInitialized = true
    logger.info('[Sentry] 已初始化')
  } catch {
    logger.warn('[Sentry] @sentry/node 未安装，跳过错误追踪')
  }
}

/**
 * 捕获异常到 Sentry
 */
export function captureException(err: Error, context?: Record<string, unknown>): void {
  if (!sentryInitialized) return

  try {
    import('@sentry/node').then((Sentry) => {
      if (context) Sentry.setContext('extra', context)
      Sentry.captureException(err)
    })
  } catch (err) {
    logger.debug("[Sentry] captureException 失败:", err)
  }
}
