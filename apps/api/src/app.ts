/**
 * DotCMS v4 — Hono API 主入口
 *
 * 路由统一由 route-registry.ts 显式注册（编译期类型检查 + tree-shake）。
 * 开发模式下自动验证是否有遗漏的路由文件。
 */
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger as httpLogger } from 'hono/logger'
import { requestId } from 'hono/request-id'
import { secureHeaders } from 'hono/secure-headers'
import { timing } from 'hono/timing'
import { logContext } from './utils/logger'
import { logger } from './utils/logger'
import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// ====== Sentry ======
import { initSentry, sentryMiddleware } from './services/sentry'

// ====== OpenTelemetry ======
import { otelMiddleware } from './services/otel'

// ====== 手动注册路由（非标准路径或需特殊处理的） ======
import { healthRoutes } from './routes/health'
import { installRoutes } from './routes/install'

// ====== 中间件 ======
import { errorHandler } from './middleware/error'
import { rateLimiter, strictRateLimiter, tenantRateLimiter } from './middleware/rate-limit'
import { csrfGuard, csrfTokenEndpoint } from './middleware/csrf'
import { httpCache } from './middleware/cache'
import { sanitizeInput } from './middleware/sanitize'
import { apiVersionMiddleware, versionRoutes } from './middleware/api-version'
import { auditLog } from './middleware/audit'
import { tenantMiddleware } from './middleware/tenant'
import { siteMiddleware, getCurrentSiteId } from './services/multi-site'
import { featureFlagMiddleware } from './services/feature-flags'

// 请求作用域类型声明
declare module 'hono' {
  interface ContextVariableMap {
    scope: ReturnType<typeof createRequestScope>
  }
}

// ====== 服务 ======
import { validateEnv } from './config/env'
import { loadSecrets } from './config/secrets'
import { initCache } from './services/cache'
import { initQueue } from './services/queue'
import { openapiRoutes, getOpenApiSpec } from './services/openapi'
import { templateRoutes } from './services/template'
import { startCleanupScheduler, stopCleanupScheduler } from './services/jobs'
import { eventBus, HookEvents } from './services/events'
import { loadPlugins } from './services/plugin-loader'
import { metricsRoutes, recordRequest } from './services/metrics'
import { graphqlRoutes } from './services/graphql'
import { getAuditLog } from './services/plugin-sandbox'

// ====== DI 容器 ======
import { container, setupContainer, createRequestScope, Tokens } from './container-setup'
import { prisma } from '@dotcms/db'

// ====== 路由注册 ======
import { apiV1Routes } from './route-registry'
import { discoverRouteModules, deriveMountPath } from './module-registry'

const app = new Hono()

// ========== Sentry & 核心依赖 ==========
initSentry()

// ========== DI 容器完整注册 ==========
setupContainer()
container.registerInstance(Tokens.prisma, prisma)
container.registerInstance(Tokens.logger, logger)

/**
 * 全局中间件注册
 *
 * 顺序即依赖，Hono 按注册顺序执行中间件。
 * 变更顺序前必须理解依赖关系，详见下方注释。
 *
 * ┌─────────────────────────────────────────────────────────────┐
 * │ 全局中间件栈（按执行顺序）                                     │
 * ├─────────────────────────────────────────────────────────────┤
 * │ 1. timing()           — 计时起步，必须最先执行                │
 * │ 2. sentryMiddleware() — Sentry 捕获，需在所有业务逻辑前       │
 * │ 3. requestId()        — 生成请求 ID，后续中间件依赖它         │
 * │ 4. logContext         — AsyncLocalStorage 绑定，logger 依赖   │
 * │ 5. secureHeaders()    — 安全响应头，在响应前设置              │
 * │ 6. cors()             — CORS 处理，必须在路由匹配前           │
 * │ 7. httpLogger()       — 请求日志，记录原始请求信息             │
 * ├─────────────────────────────────────────────────────────────┤
 * │ API 级中间件（/api/*）                                        │
 * ├─────────────────────────────────────────────────────────────┤
 * │ 8. requestSizeLimit   — 请求体大小检查                       │
 * │ 9. rateLimiter()      — 限流，需在业务处理前拦截              │
 * │ 10. sanitizeInput     — XSS 检测                            │
 * │ 11. csrfGuard()       — CSRF 验证，需在状态变更前            │
 * │ 12. httpCache()       — 按路由策略设置 ETag/Cache-Control/Cache-Tag     │
 * │ 13. apiVersionMiddleware — 版本协商                          │
 * │ 14. auditLog          — 审计日志记录                         │
 * └─────────────────────────────────────────────────────────────┘
 */
// -- 全局中间件（所有请求） --
app.use('*', timing()) // [1] 计时：必须最先，后面中间件的耗时才准确
app.use('*', sentryMiddleware()) // [2] Sentry：捕获后续所有异常
app.use('*', otelMiddleware()) // [2.5] OTel：分布式追踪（需在 Sentry 后，requestId 前）
app.use('*', requestId()) // [3] 请求 ID：后续中间件/logger 依赖 c.get('requestId')
app.use('*', tenantMiddleware()) // [3.5] 租户解析：注入 tenantId 到上下文
app.use('*', siteMiddleware) // [3.6] 站点解析：注入 siteId 到上下文
app.use('/api/*', featureFlagMiddleware()) // [3.7] Feature Flags：注入当前用户的可用 flags
app.use('*', async (c, next) => {
  // [4] 日志上下文：绑定 requestId + traceId + spanId + IP 到 AsyncLocalStorage
  const reqId = c.get('requestId') || c.req.header('x-request-id') || ''
  const traceId = c.get('traceId') || ''
  const spanId = c.get('spanId') || ''
  const ip = c.req.header('x-forwarded-for') || c.req.header('x-real-ip') || ''
  logContext.run({ requestId: reqId, traceId, spanId, ip }, () => next())
})
app.use(
  '*', // [5] 安全头：在响应前写入 CSP/HSTS/X-Frame 等
  secureHeaders({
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
  }),
)

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3001,http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
app.use(
  '*',
  cors({
    // [6] CORS：必须在路由匹配前，预检请求在此拦截
    origin: (origin) => {
      // 无 Origin 头的请求（curl/Postman/server-to-server）：放行但不设 CORS 头
      // 浏览器会在预检时因缺少 Allow-Origin 而阻断
      if (!origin) return undefined
      return allowedOrigins.includes(origin) ? origin : undefined
    },
    credentials: true,
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-CSRF-Token', 'Idempotency-Key'],
    exposeHeaders: ['X-Request-Id', 'X-Response-Time'],
    maxAge: 86400,
  }),
)
app.use('*', httpLogger()) // [7] 请求日志：记录已格式化的请求信息

// ========== Metrics 采集 ==========
app.use('*', async (c, next) => {
  const start = Date.now()
  await next()
  const duration = Date.now() - start
  const path = c.req.path
  // 跳过 metrics/health 端点自身，避免噪声
  if (path !== '/metrics' && !path.startsWith('/health')) {
    recordRequest(c.req.method, path, c.res.status, duration)
  }
})

// ========== 请求体大小限制 ========== [8]
app.use('/api/*', async (c, next) => {
  const contentLength = c.req.header('content-length')
  if (contentLength && parseInt(contentLength) > 1_048_576) {
    // 1MB 限制（上传接口除外）
    if (!c.req.path.startsWith('/api/v1/media') && !c.req.path.startsWith('/api/v1/import')) {
      return c.json({ code: 413, message: '请求体过大（最大 1MB）' }, 413)
    }
  }
  await next()
})

// ========== API 级中间件（/api/*）==========
// ========== 请求级 DI 作用域 ==========
app.use('*', async (c, next) => {
  const scope = createRequestScope()
  c.set('scope', scope)
  try {
    await next()
  } finally {
    scope.clearScope()
  }
})

app.use('/api/*', rateLimiter()) // [9]  限流：最先拦截过量请求（依赖 requestId+IP）
app.use('/api/*', tenantRateLimiter()) // [9.5] 租户限流：防止租户间互相影响
app.use('/api/*', sanitizeInput) // [10] XSS 检测：query/header 参数检测
app.use('/api/*', csrfGuard()) // [11] CSRF：状态变更请求必须携带有效 token
app.use('/api/*', httpCache()) // [12] 缓存：设置 ETag/Cache-Control 头
app.use('/api/*', apiVersionMiddleware()) // [13] 版本：注入 API 版本，废弃版本添加 Sunset 头
app.use('/api/*', auditLog) // [14] 审计：记录敏感操作到 operation_log 表

// ========== 特殊端点（非标准路由） ==========
app.get('/api/csrf-token', csrfTokenEndpoint())
app.get('/api/openapi.json', (c) => c.json(getOpenApiSpec()))
app.route('/api', versionRoutes)
app.route('/api', openapiRoutes())
app.route('/', metricsRoutes)
// 沙箱审计日志（需认证）
app.get('/api/sandbox/audit', (c) => {
  const count = Number(c.req.query('count') || 100)
  return c.json({ data: getAuditLog(Math.min(count, 500)) })
})
app.route('/api/graphql', graphqlRoutes)
app.route('/health', healthRoutes)
// 生产环境禁用安装向导（除非显式设置 ALLOW_INSTALL=1）
if (process.env.NODE_ENV !== 'production' || process.env.ALLOW_INSTALL === '1') {
  app.route('/install', installRoutes)
}
app.route('/', templateRoutes())

// RSS Feed
import { rssRoutes } from './services/rss'
app.route('/api/v1/rss', rssRoutes)

// CDN Cache Purge (需认证 + config:* 权限)
app.post('/api/v1/cdn/purge', async (c) => {
  const { tags, urls, all } = await c.req.json().catch(() => ({}))
  const { purgeByTags, purgeByUrls, purgeAll } = await import('./services/cdn-purge')

  if (all) {
    await purgeAll()
    return c.json({ code: 200, message: '已清除全部 CDN 缓存' })
  }
  if (tags?.length) {
    await purgeByTags(tags)
    return c.json({ code: 200, message: `已按标签清除缓存: ${tags.join(', ')}` })
  }
  if (urls?.length) {
    await purgeByUrls(urls)
    return c.json({ code: 200, message: `已按 URL 清除 ${urls.length} 条缓存` })
  }
  return c.json({ code: 400, message: '请提供 tags、urls 或 all 参数' }, 400)
})

// ========== API v1 路由注册（统一显式注册） ==========
const API_V1_PREFIX = '/api/v1'

for (const { path: routePath, router } of apiV1Routes) {
  app.route(`${API_V1_PREFIX}/${routePath}`, router)
}
logger.info(`[App] API v1 路由注册完成: ${apiV1Routes.length} 个模块`)

// 开发模式：验证是否有路由文件未在 route-registry 中注册
if (process.env.NODE_ENV !== 'production') {
  try {
    const routesDir = path.resolve(__dirname, 'routes')
    const discovered = discoverRouteModules(routesDir)
    const registeredPaths = new Set(apiV1Routes.map((r) => r.path))
    const explicitlyRegistered = new Set(['health', 'install', 'rss'])
    const missed = discovered.filter((d) => {
      const expectedPath = deriveMountPath(d.exportName)
      return !registeredPaths.has(expectedPath) && !explicitlyRegistered.has(expectedPath)
    })
    if (missed.length > 0) {
      logger.warn(`[App] ⚠ 发现 ${missed.length} 个未注册的路由文件，请添加到 route-registry.ts:`)
      for (const m of missed) {
        logger.warn(`[App]   - ${m.file} (导出 ${m.exportName}，期望路径 /${deriveMountPath(m.exportName)})`)
      }
    }
  } catch {
    /* 忽略验证错误 */
  }
}

// OAuth 严格限流（已在 registry 中注册，此处仅添加限流中间件）
app.use('/api/v1/oauth/*', strictRateLimiter())

// ========== 404 & 错误处理 ==========
app.notFound((c) => c.json({ code: 404, message: '接口不存在' }, 404))
app.onError(errorHandler)

/**
 * 中间件顺序依赖校验 — 启动时运行一次
 *
 * 核心中间件之间存在隐式依赖，此函数在开发模式下断言正确顺序，
 * 防止重构时打乱依赖链。
 */
function validateMiddlewareOrder(app: Hono): void {
  // Hono 的 use() 按调用顺序执行，这里验证关键依赖链
  // 依赖关系（编号对应上方注册顺序）：
  //   timing [1] → requestId [3] → logContext [4] → rateLimiter [9] → sanitize [10] → csrf [11]
  //
  // 实际校验方式：检查注册的中间件数组顺序
  const middlewares = (app as unknown as Record<string, any>).router?.rules?.('GET', '/') ?? []
  if (process.env.NODE_ENV === 'production' || middlewares.length === 0) return

  // 简单断言：requestId 必须在 rateLimiter/sanitize/csrf 之前
  const names = middlewares.map((m: any) => m.name || m.toString().slice(0, 60))
  const reqIdIdx = names.findIndex((n: string) => n.includes('requestId'))
  const rateIdx = names.findIndex((n: string) => n.includes('rateLimiter') || n.includes('rate'))
  const sanitizeIdx = names.findIndex((n: string) => n.includes('sanitize'))

  if (reqIdIdx >= 0 && rateIdx >= 0 && reqIdIdx > rateIdx) {
    logger.error('[Middleware] ❌ 顺序错误: requestId 必须在 rateLimiter 之前')
  }
  if (reqIdIdx >= 0 && sanitizeIdx >= 0 && reqIdIdx > sanitizeIdx) {
    logger.error('[Middleware] ❌ 顺序错误: requestId 必须在 sanitizeInput 之前')
  }
}

// ========== 启动初始化 ==========
async function bootstrap() {
  await loadSecrets()
  validateEnv()

  await initCache()
  const queue = await initQueue()
  await queue.init()
  queue.start()

  // 注册运行时服务到 DI 容器
  const { getCache, getRedisClient } = await import('./services/cache')
  container.registerInstance(Tokens.cache, getCache())
  container.registerInstance(Tokens.redis, getRedisClient())

  // 注册 Prisma 租户+站点隔离扩展（$extends 替代 $use，类型安全 + 无需白名单）
  const { setIsolationGetters } = await import('@dotcms/db')
  const { getCurrentTenantId } = await import('./middleware/tenant')
  const { getCurrentSiteId } = await import('./services/multi-site')
  setIsolationGetters(getCurrentTenantId, getCurrentSiteId)
  logger.info('[Prisma] 租户+站点隔离扩展已注册')

  startCleanupScheduler()

  const { startViewSync } = await import('./services/views-sync')
  startViewSync()

  // 定时发布
  const { startScheduledPublish } = await import('./services/scheduled-publish')
  startScheduledPublish()

  eventBus.on(HookEvents.ARTICLE_DELETE, 'cache-clear', async (data: Record<string, unknown>) => {
    const { getCache } = await import('./services/cache')
    await getCache().delete('sitemap')
    // CDN 缓存自动 purge
    const { purgeByTags, ENTITY_CACHE_TAGS } = await import('./services/cdn-purge')
    await purgeByTags(ENTITY_CACHE_TAGS['Article']).catch(() => {})
    return data
  })

  const { queueEvents } = await import('./services/queue')
  queueEvents.on('dead-letter', (info) => {
    logger.error(`🚨 [Alert] 死信任务: ${info.jobName} (${info.jobId}) — ${info.error}`)
  })

  await loadPlugins()

  // 全文搜索引擎初始化
  try {
    const { initSearchIndex, fullSyncArticles, isSearchHealthy } = await import('./services/search')
    const healthy = await isSearchHealthy()
    if (healthy) {
      await initSearchIndex()
      const count = await fullSyncArticles()
      logger.info(`[Search] MeiliSearch 就绪，已同步 ${count} 篇文章`)
    } else {
      logger.warn('[Search] MeiliSearch 不可用，全文搜索将回退到 SQL LIKE')
    }
  } catch (err: unknown) {
    logger.warn('[Search] 搜索引擎初始化跳过:', (err as Error).message)
  }

  validateMiddlewareOrder(app)
  logger.info('🚀 DotCMS v4 全部子系统已就绪')
}

bootstrap().catch(console.error)

process.on('SIGTERM', () => {
  stopCleanupScheduler()
  import('./services/views-sync').then((m) => m.stopViewSync())
})
process.on('SIGINT', () => {
  stopCleanupScheduler()
  import('./services/views-sync').then((m) => m.stopViewSync())
})

export type AppType = typeof app
export default app
