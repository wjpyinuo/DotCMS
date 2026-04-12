/**
 * DotCMS v3 — Hono API 主入口
 *
 * 中间件注册 → middleware-stack.ts
 * 启动引导   → bootstrap.ts
 * 路由注册   → route-registry.ts（显式注册，编译期类型检查）
 */
import { Hono } from 'hono'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { logger } from './utils/logger'
import { initSentry } from './services/sentry'
import { errorHandler } from './middleware/error'
import { strictRateLimiter } from './middleware/rate-limit'
import { csrfTokenEndpoint } from './middleware/csrf'
import { versionRoutes } from './middleware/api-version'
import { openapiRoutes, getOpenApiSpec } from './services/openapi'
import { templateRoutes } from './services/template'
import { stopCleanupScheduler } from './services/jobs'
import { metricsRoutes } from './services/metrics'
import { graphqlRoutes } from './services/graphql'
import { getAuditLog } from './services/plugin-sandbox'
import { rssRoutes } from './services/rss'
import { setupContainer, createRequestScope, Tokens } from './container-setup'
import { prisma } from '@dotcms/db'
import { healthRoutes } from './routes/health'
import { installRoutes } from './routes/install'
import { apiV1Routes } from './route-registry'
import { discoverRouteModules, deriveMountPath } from './module-registry'
import { registerMiddleware } from './middleware-stack'
import { bootstrap } from './bootstrap'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// 请求作用域类型声明
declare module 'hono' {
  interface ContextVariableMap {
    scope: ReturnType<typeof createRequestScope>
  }
}

const app = new Hono()

// ========== 初始化 ==========
initSentry()
setupContainer()

// ========== 中间件 ==========
registerMiddleware(app)

// ========== 特殊端点 ==========
app.get('/api/csrf-token', csrfTokenEndpoint())
app.get('/api/openapi.json', (c) => c.json(getOpenApiSpec()))
app.route('/api', versionRoutes)
app.route('/api', openapiRoutes())
app.route('/', metricsRoutes)
app.get('/api/sandbox/audit', (c) => {
  const count = Number(c.req.query('count') || 100)
  return c.json({ data: getAuditLog(Math.min(count, 500)) })
})
app.route('/api/graphql', graphqlRoutes)
app.route('/health', healthRoutes)
if (process.env.NODE_ENV !== 'production' || process.env.ALLOW_INSTALL === '1') {
  app.route('/install', installRoutes)
}
app.route('/', templateRoutes())
app.route('/api/v1/rss', rssRoutes)

// CDN Cache Purge
app.post('/api/v1/cdn/purge', async (c) => {
  const { tags, urls, all } = await c.req.json().catch(() => ({}))
  const { purgeByTags, purgeByUrls, purgeAll } = await import('./services/cdn-purge')
  if (all) { await purgeAll(); return c.json({ code: 200, message: '已清除全部 CDN 缓存' }) }
  if (tags?.length) { await purgeByTags(tags); return c.json({ code: 200, message: `已按标签清除缓存: ${tags.join(', ')}` }) }
  if (urls?.length) { await purgeByUrls(urls); return c.json({ code: 200, message: `已按 URL 清除 ${urls.length} 条缓存` }) }
  return c.json({ code: 400, message: '请提供 tags、urls 或 all 参数' }, 400)
})

// ========== API v1 路由 ==========
const API_V1_PREFIX = '/api/v1'
for (const { path: routePath, router } of apiV1Routes) {
  app.route(`${API_V1_PREFIX}/${routePath}`, router)
}
logger.info(`[App] API v1 路由注册完成: ${apiV1Routes.length} 个模块`)

// 开发模式：验证是否有未注册的路由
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
      logger.warn(`[App] ⚠ 发现 ${missed.length} 个未注册的路由文件`)
      for (const m of missed) logger.warn(`[App]   - ${m.file} (${m.exportName})`)
    }
  } catch { /* ignore */ }
}

// OAuth 严格限流
app.use('/api/v1/oauth/*', strictRateLimiter())

// ========== 404 & 错误处理 ==========
app.notFound((c) => c.json({ code: 404, message: '接口不存在' }, 404))
app.onError(errorHandler)

// ========== 启动 ==========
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
