/**
 * 全局中间件栈 — 按执行顺序注册
 *
 * 中间件顺序即依赖，变更前必须理解依赖关系。
 *
 * ┌─────────────────────────────────────────────────────────────┐
 * │ 全局中间件栈（按执行顺序）                                     │
 * ├─────────────────────────────────────────────────────────────┤
 * │ 1. timing()           — 计时起步，必须最先执行                │
 * │ 2. sentryMiddleware() — Sentry 捕获，需在所有业务逻辑前       │
 * │ 3. otelMiddleware()   — OTel 分布式追踪                      │
 * │ 4. requestId()        — 生成请求 ID，后续中间件依赖它         │
 * │ 5. tenantMiddleware() — 租户解析                             │
 * │ 6. siteMiddleware     — 站点解析                             │
 * │ 7. logContext         — AsyncLocalStorage 绑定               │
 * │ 8. secureHeaders()    — 安全响应头                           │
 * │ 9. cors()             — CORS 处理                            │
 * │ 10. httpLogger()      — 请求日志                             │
 * ├─────────────────────────────────────────────────────────────┤
 * │ API 级中间件（/api/*）                                        │
 * ├─────────────────────────────────────────────────────────────┤
 * │ 11. requestSizeLimit  — 请求体大小检查                       │
 * │ 12. requestScope      — DI 作用域                           │
 * │ 13. rateLimiter()     — 限流                                │
 * │ 14. tenantRateLimiter — 租户限流                            │
 * │ 15. sanitizeInput     — XSS 检测                            │
 * │ 16. csrfGuard()       — CSRF 验证                           │
 * │ 17. httpCache()       — 缓存头                              │
 * │ 18. apiVersionMiddleware — 版本协商                          │
 * │ 19. auditLog          — 审计日志                            │
 * └─────────────────────────────────────────────────────────────┘
 */
import type { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger as httpLogger } from 'hono/logger'
import { requestId } from 'hono/request-id'
import { secureHeaders } from 'hono/secure-headers'
import { timing } from 'hono/timing'
import { logContext } from './utils/logger'

import { sentryMiddleware } from './services/sentry'
import { otelMiddleware } from './services/otel'
import { rateLimiter, tenantRateLimiter } from './middleware/rate-limit'
import { csrfGuard } from './middleware/csrf'
import { httpCache } from './middleware/cache'
import { sanitizeInput } from './middleware/sanitize'
import { apiVersionMiddleware } from './middleware/api-version'
import { auditLog } from './middleware/audit'
import { tenantMiddleware } from './middleware/tenant'
import { siteMiddleware } from './services/multi-site'
import { featureFlagMiddleware } from './services/feature-flags'
import { createRequestScope } from './container-setup'
import { recordRequest } from './services/metrics'

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3001,http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

/**
 * 注册全部中间件到 Hono 实例
 */
export function registerMiddleware(app: Hono): void {
  // -- 全局中间件 --
  app.use('*', timing())                                          // [1]
  app.use('*', sentryMiddleware())                                // [2]
  app.use('*', otelMiddleware())                                  // [2.5]
  app.use('*', requestId())                                       // [3]
  app.use('*', tenantMiddleware())                                // [3.5]
  app.use('*', siteMiddleware)                                    // [3.6]
  app.use('/api/*', featureFlagMiddleware())                      // [3.7]
  app.use('*', async (c, next) => {                               // [4] logContext
    const reqId = c.get('requestId') || c.req.header('x-request-id') || ''
    const traceId = c.get('traceId') || ''
    const spanId = c.get('spanId') || ''
    const ip = c.req.header('x-forwarded-for') || c.req.header('x-real-ip') || ''
    logContext.run({ requestId: reqId, traceId, spanId, ip }, () => next())
  })
  app.use('*', secureHeaders({                                    // [5]
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'"],
      fontSrc: ["'self'", 'data:'],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
    crossOriginEmbedderPolicy: false,
    xFrameOptions: 'DENY',
    xContentTypeOptions: 'nosniff',
    referrerPolicy: 'strict-origin-when-cross-origin',
    permissionsPolicy: { camera: [], microphone: [], geolocation: [] },
  }))
  app.use('*', cors({                                             // [6]
    origin: (origin) => {
      if (!origin) return undefined
      return allowedOrigins.includes(origin) ? origin : undefined
    },
    credentials: true,
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-CSRF-Token', 'Idempotency-Key'],
    exposeHeaders: ['X-Request-Id', 'X-Response-Time'],
    maxAge: 86400,
  }))
  app.use('*', httpLogger())                                      // [7]

  // -- Metrics 采集 --
  app.use('*', async (c, next) => {
    const start = Date.now()
    await next()
    const duration = Date.now() - start
    const path = c.req.path
    if (path !== '/metrics' && !path.startsWith('/health')) {
      recordRequest(c.req.method, path, c.res.status, duration)
    }
  })

  // -- API 级中间件 --
  app.use('/api/*', async (c, next) => {                          // [11] 请求体大小
    const contentLength = c.req.header('content-length')
    if (contentLength && parseInt(contentLength) > 1_048_576) {
      if (!c.req.path.startsWith('/api/v1/media') && !c.req.path.startsWith('/api/v1/import')) {
        return c.json({ code: 413, message: '请求体过大（最大 1MB）' }, 413)
      }
    }
    await next()
  })
  app.use('*', async (c, next) => {                               // [12] DI 作用域
    const scope = createRequestScope()
    c.set('scope', scope)
    try { await next() }
    finally { scope.clearScope() }
  })
  app.use('/api/*', rateLimiter())                                // [13]
  app.use('/api/*', tenantRateLimiter())                          // [14]
  app.use('/api/*', sanitizeInput)                                // [15]
  app.use('/api/*', csrfGuard())                                  // [16]
  app.use('/api/*', httpCache())                                  // [17]
  app.use('/api/*', apiVersionMiddleware())                       // [18]
  app.use('/api/*', auditLog)                                     // [19]
}
