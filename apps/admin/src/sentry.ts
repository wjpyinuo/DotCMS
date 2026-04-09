/**
 * Sentry 前端错误追踪（E5）
 *
 * 在 main.ts 中最先 import 和调用。
 * 环境变量: VITE_SENTRY_DSN — 未设置则不启用
 */
import * as Sentry from '@sentry/vue'
import type { App } from 'vue'
import type { Router } from 'vue-router'

export function initSentry(app: App, router: Router): void {
  const dsn = import.meta.env.VITE_SENTRY_DSN
  if (!dsn) return

  Sentry.init({
    app,
    dsn,
    environment: import.meta.env.MODE,
    // 生产环境才发送
    enabled: import.meta.env.PROD,
    // 性能追踪采样（生产 10%，开发不采样）
    tracesSampleRate: import.meta.env.PROD ? 0.1 : 0,
    // Vue 特有集成
    integrations: [
      Sentry.browserTracingIntegration({ router }),
      Sentry.replayIntegration(),
    ],
    // Session Replay 采样（生产 1%）
    replaysSessionSampleRate: 0.01,
    replaysOnErrorSampleRate: 1.0,
    // 排除已知非错误
    ignoreErrors: [
      'Request failed with status code 401',
      'Request failed with status code 403',
      'Network Error',
    ],
    // PII 脱敏
    sendDefaultPii: false,
  })
}
