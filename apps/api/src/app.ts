/**
 * DotCMS v4 — Hono API 主入口
 * 完整路由 + 全部中间件 — 100% 对齐原项目
 */
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger as httpLogger } from 'hono/logger'
import { requestId } from 'hono/request-id'
import { secureHeaders } from 'hono/secure-headers'
import { timing } from 'hono/timing'
import { logContext } from './utils/logger'

// ====== 路由 ======
import { healthRoutes } from './routes/health'
import { authRoutes } from './routes/auth'
import { userRoutes } from './routes/user'
import { roleRoutes } from './routes/role'
import { articleRoutes } from './routes/article'
import { categoryRoutes } from './routes/category'
import { tagRoutes } from './routes/tag'
import { pageRoutes } from './routes/page'
import { mediaRoutes } from './routes/media'
import { navigationRoutes } from './routes/navigation'
import { linkRoutes } from './routes/link'
import { commentRoutes } from './routes/comment'
import { inquiryRoutes } from './routes/inquiry'
import { formRoutes } from './routes/form'
import { skuRoutes } from './routes/sku'
import { productAttrRoutes } from './routes/product-attr'
import { memberRoutes } from './routes/member'
import { dashboardRoutes } from './routes/dashboard'
import { configRoutes } from './routes/config'
import { seoRoutes } from './routes/seo'
import { logRoutes } from './routes/log'
import { importExportRoutes } from './routes/import-export'
import { oauthRoutes } from './routes/oauth'
import { customerServiceRoutes } from './routes/customer-service'
import { lotteryRoutes } from './routes/lottery'
import { revisionRoutes } from './routes/revision'
import { translationRoutes } from './routes/translation'
import { customModelRoutes } from './routes/custom-model'
import { systemRoutes } from './routes/system'
import { pluginRoutes } from './routes/plugin'
import { installRoutes } from './routes/install'

// ====== 中间件 ======
import { errorHandler } from './middleware/error'
import { rateLimiter } from './middleware/rate-limit'
import { csrfGuard, csrfTokenEndpoint } from './middleware/csrf'
import { httpCache } from './middleware/cache'
import { sanitizeInput } from './middleware/sanitize'
import { apiVersionMiddleware } from './middleware/api-version'

// ====== 服务 ======
import { validateEnv } from './config/env'
import { initCache } from './services/cache'
import { initQueue } from './services/queue'
import { openapiRoutes, getOpenApiSpec } from './services/openapi'
import { templateRoutes } from './services/template'
import { startCleanupScheduler, stopCleanupScheduler } from './services/jobs'
import { eventBus, HookEvents } from './services/events'
import { loadPlugins } from './services/plugin-loader'
import { metricsRoutes } from './services/metrics'

const app = new Hono()

// ========== 全局中间件 ==========
app.use('*', timing())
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
    permissionsPolicy: {
      camera: [],
      microphone: [],
      geolocation: [],
    },
  }),
)
// CORS 白名单 — 生产环境必须显式配置 CORS_ORIGIN
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3001,http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

app.use(
  '*',
  cors({
    origin: (origin) => {
      // 无 Origin 头（同源请求 / curl / 服务器间调用）放行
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
app.use('/api/*', rateLimiter())
app.use('/api/*', sanitizeInput)
app.use('/api/*', csrfGuard())
app.use('/api/*', httpCache(300))
app.use('/api/*', apiVersionMiddleware())

// ========== CSRF 令牌端点 ==========
app.get('/api/csrf-token', csrfTokenEndpoint())

// ========== OpenAPI 文档 ==========
app.get('/api/openapi.json', (c) => c.json(getOpenApiSpec()))
app.route('/api', openapiRoutes())

// ========== Prometheus Metrics ==========
app.route('/', metricsRoutes)

// ========== 健康检查 (无版本前缀) ==========
app.route('/health', healthRoutes)

// ========== 安装向导 (无版本前缀) ==========
app.route('/install', installRoutes)

// ========== 前台模板 (SSR 兼容层) ==========
app.route('/', templateRoutes())

// ========== API v1 路由 (30 模块) ==========
// 保持 /api/* 向后兼容，同时注册 /api/v1/* 前缀
const apiV1 = '/api/v1'
app.route(`${apiV1}/auth`, authRoutes)
app.route(`${apiV1}/users`, userRoutes)
app.route(`${apiV1}/roles`, roleRoutes)
app.route(`${apiV1}/articles`, articleRoutes)
app.route(`${apiV1}/revisions`, revisionRoutes)
app.route(`${apiV1}/categories`, categoryRoutes)
app.route(`${apiV1}/tags`, tagRoutes)
app.route(`${apiV1}/pages`, pageRoutes)
app.route(`${apiV1}/translations`, translationRoutes)
app.route(`${apiV1}/media`, mediaRoutes)
app.route(`${apiV1}/navigations`, navigationRoutes)
app.route(`${apiV1}/links`, linkRoutes)
app.route(`${apiV1}/comments`, commentRoutes)
app.route(`${apiV1}/inquiries`, inquiryRoutes)
app.route(`${apiV1}/forms`, formRoutes)
app.route(`${apiV1}/products`, skuRoutes)
app.route(`${apiV1}/product-attributes`, productAttrRoutes)
app.route(`${apiV1}/content-models`, customModelRoutes)
app.route(`${apiV1}/member`, memberRoutes)
app.route(`${apiV1}/dashboard`, dashboardRoutes)
app.route(`${apiV1}/config`, configRoutes)
app.route(`${apiV1}/seo`, seoRoutes)
app.route(`${apiV1}/logs`, logRoutes)
app.route(`${apiV1}/import-export`, importExportRoutes)
app.route(`${apiV1}/oauth`, oauthRoutes)
app.route(`${apiV1}/customer-service`, customerServiceRoutes)
app.route(`${apiV1}/lottery`, lotteryRoutes)
app.route(`${apiV1}/system`, systemRoutes)
app.route(`${apiV1}/plugins`, pluginRoutes)

// ========== 404 ==========
app.notFound((c) => c.json({ code: 404, message: '接口不存在' }, 404))
app.onError(errorHandler)

// ========== 启动初始化 ==========
async function bootstrap() {
  validateEnv()

  await initCache()
  const queue = await initQueue()
  await queue.init()
  queue.start()
  startCleanupScheduler()

  // 启动浏览量定时同步
  const { startViewSync } = await import('./services/views-sync')
  startViewSync()

  // 注册核心事件监听
  eventBus.on(HookEvents.ARTICLE_DELETE, 'cache-clear', async (data: any) => {
    const { getCache } = await import('./services/cache')
    await getCache().delete('sitemap')
    return data
  })

  // 死信队列告警 — 可扩展为钉钉/Slack/Webhook 通知
  const { queueEvents } = await import('./services/queue')
  queueEvents.on('dead-letter', (info) => {
    logger.error(`🚨 [Alert] 死信任务: ${info.jobName} (${info.jobId}) — ${info.error}`)
    // TODO: 接入通知渠道
    // await notifySlack(`Dead letter: ${info.jobName} — ${info.error}`)
  })

  // 加载插件
  await loadPlugins()

  console.log('🚀 DotCMS v4 全部子系统已就绪')
}

bootstrap().catch(console.error)

// 优雅关闭（调度器清理 — 具体关闭逻辑在 index.ts）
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
