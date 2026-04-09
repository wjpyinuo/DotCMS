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

// ====== 服务 ======
import { initCache } from './services/cache'
import { initQueue } from './services/queue'
import { openapiRoutes, getOpenApiSpec } from './services/openapi'
import { templateRoutes } from './services/template'
import { startCleanupScheduler, stopCleanupScheduler } from './services/jobs'
import { eventBus, HookEvents } from './services/events'
import { loadPlugins } from './services/plugin-loader'

const app = new Hono()

// ========== 全局中间件 ==========
app.use('*', timing())
app.use('*', requestId())
app.use('*', async (c, next) => {
  const reqId = c.get('requestId') || c.req.header('x-request-id') || ''
  const ip = c.req.header('x-forwarded-for') || c.req.header('x-real-ip') || ''
  logContext.run({ requestId: reqId, ip }, () => next())
})
app.use('*', secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],  // Ant Design 需要
    imgSrc: ["'self'", 'data:', 'https:'],
    connectSrc: ["'self'"],
    fontSrc: ["'self'", 'data:'],
    objectSrc: ["'none'"],
    frameAncestors: ["'none'"],
  },
  crossOriginEmbedderPolicy: false,  // 兼容图片/媒体嵌入
  xFrameOptions: 'DENY',
  xContentTypeOptions: 'nosniff',
  referrerPolicy: 'strict-origin-when-cross-origin',
  permissionsPolicy: {
    camera: [],
    microphone: [],
    geolocation: [],
  },
}))
// CORS 白名单 — 生产环境必须显式配置 CORS_ORIGIN
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3001,http://localhost:5173')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean)

app.use('*', cors({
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
}))
app.use('*', httpLogger())
app.use('/api/*', rateLimiter())
app.use('/api/*', sanitizeInput)
app.use('/api/*', csrfGuard())
app.use('/api/*', httpCache(300))

// ========== CSRF 令牌端点 ==========
app.get('/api/csrf-token', csrfTokenEndpoint())

// ========== OpenAPI 文档 ==========
app.get('/api/openapi.json', (c) => c.json(getOpenApiSpec()))
app.route('/api', openapiRoutes())

// ========== 健康检查 ==========
app.route('/health', healthRoutes)

// ========== 安装向导 ==========
app.route('/install', installRoutes)

// ========== 前台模板 (SSR 兼容层) ==========
app.route('/', templateRoutes())

// ========== API 路由 (30 模块) ==========
app.route('/api/auth', authRoutes)
app.route('/api/users', userRoutes)
app.route('/api/roles', roleRoutes)
app.route('/api/articles', articleRoutes)
app.route('/api/revisions', revisionRoutes)
app.route('/api/categories', categoryRoutes)
app.route('/api/tags', tagRoutes)
app.route('/api/pages', pageRoutes)
app.route('/api/translations', translationRoutes)
app.route('/api/media', mediaRoutes)
app.route('/api/navigations', navigationRoutes)
app.route('/api/links', linkRoutes)
app.route('/api/comments', commentRoutes)
app.route('/api/inquiries', inquiryRoutes)
app.route('/api/forms', formRoutes)
app.route('/api/products', skuRoutes)
app.route('/api/product-attributes', productAttrRoutes)
app.route('/api/content-models', customModelRoutes)
app.route('/api/member', memberRoutes)
app.route('/api/dashboard', dashboardRoutes)
app.route('/api/config', configRoutes)
app.route('/api/seo', seoRoutes)
app.route('/api/logs', logRoutes)
app.route('/api/import-export', importExportRoutes)
app.route('/api/oauth', oauthRoutes)
app.route('/api/customer-service', customerServiceRoutes)
app.route('/api/lottery', lotteryRoutes)
app.route('/api/system', systemRoutes)
app.route('/api/plugins', pluginRoutes)

// ========== 404 ==========
app.notFound((c) => c.json({ code: 404, message: '接口不存在' }, 404))
app.onError(errorHandler)

// ========== 启动初始化 ==========
async function bootstrap() {
  // ---- 环境变量校验 ----
  const requiredEnvVars = ['DATABASE_URL', 'JWT_SECRET', 'ENCRYPTION_KEY'] as const
  const missing = requiredEnvVars.filter(key => !process.env[key])
  if (missing.length > 0) {
    console.error(`❌ 缺少必需的环境变量: ${missing.join(', ')}`)
    console.error('请参考 .env.example 配置后重新启动')
    process.exit(1)
  }
  // 校验密钥长度
  if (process.env.JWT_SECRET!.length < 32) {
    console.error('❌ JWT_SECRET 长度不足 32 字符，请使用更安全的密钥')
    process.exit(1)
  }
  if (process.env.ENCRYPTION_KEY!.length < 32) {
    console.error('❌ ENCRYPTION_KEY 长度不足 32 字符，请使用更安全的密钥')
    process.exit(1)
  }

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

  // 加载插件
  await loadPlugins()

  console.log('🚀 DotCMS v4 全部子系统已就绪')
}

bootstrap().catch(console.error)

// 优雅关闭（调度器清理 — 具体关闭逻辑在 index.ts）
process.on('SIGTERM', () => { stopCleanupScheduler(); import('./services/views-sync').then(m => m.stopViewSync()) })
process.on('SIGINT', () => { stopCleanupScheduler(); import('./services/views-sync').then(m => m.stopViewSync()) })

export type AppType = typeof app
export default app
