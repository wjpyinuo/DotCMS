/**
 * DotCMS v4 — Hono API 主入口（模块化注册）
 *
 * 路由模块通过 module-registry 自动发现注册，
 * 不再需要手动 import 每个路由文件。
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

// ====== 手动注册路由（非标准路径或需特殊处理的） ======
import { healthRoutes } from './routes/health'
import { installRoutes } from './routes/install'

// ====== 中间件 ======
import { errorHandler } from './middleware/error'
import { rateLimiter, strictRateLimiter } from './middleware/rate-limit'
import { csrfGuard, csrfTokenEndpoint } from './middleware/csrf'
import { httpCache } from './middleware/cache'
import { sanitizeInput } from './middleware/sanitize'
import { apiVersionMiddleware } from './middleware/api-version'
import { auditLog } from './middleware/audit'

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

// ====== DI 容器 ======
import { container, setupContainer, Tokens } from './container-setup'
import { prisma } from '@dotcms/db'

// ====== 路由注册 ======
import { apiV1Routes } from './route-registry'
import { discoverRouteModules, registerModules } from './module-registry'

const app = new Hono()

// ========== Sentry & 核心依赖 ==========
initSentry()

// ========== DI 容器完整注册 ==========
setupContainer()
container.registerInstance(Tokens.prisma, prisma)
container.registerInstance(Tokens.logger, logger)

// ========== 全局中间件 ==========
app.use('*', timing())
app.use('*', sentryMiddleware())
app.use('*', requestId())
app.use('*', async (c, next) => {
  const reqId = c.get('requestId') || c.req.header('x-request-id') || ''
  const ip = c.req.header('x-forwarded-for') || c.req.header('x-real-ip') || ''
  logContext.run({ requestId: reqId, ip }, () => next())
})
app.use(
  '*',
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
  .split(',').map(s => s.trim()).filter(Boolean)
app.use(
  '*',
  cors({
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
app.use('*', httpLogger())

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

// ========== 请求体大小限制 ==========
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

// ========== API 中间件 ==========
app.use('/api/*', rateLimiter())
app.use('/api/*', sanitizeInput)
app.use('/api/*', csrfGuard())
app.use('/api/*', httpCache(300))
app.use('/api/*', apiVersionMiddleware())
app.use('/api/*', auditLog)

// ========== 特殊端点（非标准路由） ==========
app.get('/api/csrf-token', csrfTokenEndpoint())
app.get('/api/openapi.json', (c) => c.json(getOpenApiSpec()))
app.route('/api', openapiRoutes())
app.route('/', metricsRoutes)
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

// ========== API v1 路由注册 ==========
const API_V1_PREFIX = '/api/v1'

if (process.env.AUTO_REGISTER === '1') {
  // 自动注册模式：扫描 routes/ 子目录，动态发现并注册所有路由
  await registerModules(app, {
    routesDir: path.resolve(__dirname, 'routes'),
    prefix: API_V1_PREFIX,
    skip: ['health', 'install'], // 这些已在上方单独注册
  })
} else {
  // 显式注册模式（生产推荐）：编译期类型检查 + tree-shake
  for (const { path: routePath, router } of apiV1Routes) {
    app.route(`${API_V1_PREFIX}/${routePath}`, router)
  }
  logger.info(`[App] API v1 路由显式注册完成: ${apiV1Routes.length} 个模块`)
}

// 开发模式：验证显式注册是否遗漏路由文件
if (process.env.NODE_ENV !== 'production' && process.env.AUTO_REGISTER !== '1') {
  try {
    const routesDir = path.resolve(__dirname, 'routes')
    const discovered = discoverRouteModules(routesDir)
    const registeredPaths = new Set(apiV1Routes.map(r => r.path))
    // 单独注册的路由不算遗漏
    const explicitlyRegistered = new Set(['health', 'install', 'rss'])
    const missed = discovered.filter(d => {
      const expectedPath = deriveMountPath(d.exportName)
      return !registeredPaths.has(expectedPath) && !explicitlyRegistered.has(expectedPath)
    })
    if (missed.length > 0) {
      logger.warn(`[App] ⚠ 发现 ${missed.length} 个未注册的路由文件:`)
      for (const m of missed) {
        logger.warn(`[App]   - ${m.file} (导出 ${m.exportName}，期望路径 /${deriveMountPath(m.exportName)})`)
      }
    }
  } catch { /* 忽略验证错误 */ }
}

/** 辅助：从导出名推导挂载路径（与 route-registry 一致） */
function deriveMountPath(exportName: string): string {
  return exportName
    .replace(/Routes$/, '')
    .replace(/([A-Z])/g, '-$1')
    .toLowerCase()
    .replace(/^-/, '')
}

// OAuth 严格限流（已在 registry 中注册，此处仅添加限流中间件）
app.use('/api/v1/oauth/*', strictRateLimiter())

// ========== 404 & 错误处理 ==========
app.notFound((c) => c.json({ code: 404, message: '接口不存在' }, 404))
app.onError(errorHandler)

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

  startCleanupScheduler()

  const { startViewSync } = await import('./services/views-sync')
  startViewSync()

  // 定时发布
  const { startScheduledPublish } = await import('./services/scheduled-publish')
  startScheduledPublish()

  eventBus.on(HookEvents.ARTICLE_DELETE, 'cache-clear', async (data: Record<string, unknown>) => {
    const { getCache } = await import('./services/cache')
    await getCache().delete('sitemap')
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

  logger.info('🚀 DotCMS v4 全部子系统已就绪')
}

bootstrap().catch(console.error)

process.on('SIGTERM', () => {
  stopCleanupScheduler()
  import('./services/views-sync').then(m => m.stopViewSync())
})
process.on('SIGINT', () => {
  stopCleanupScheduler()
  import('./services/views-sync').then(m => m.stopViewSync())
})

export type AppType = typeof app
export default app
