import { errorMessage } from './utils/errors'
/**
 * 应用启动引导 — 初始化全部子系统
 */
import { validateEnv } from './config/env'
import { loadSecrets } from './config/secrets'
import { initCache, getCache, getRedisClient } from './services/cache'
import { initQueue } from './services/queue'
import { startCleanupScheduler } from './services/jobs'
import { eventBus, HookEvents } from './services/events'
import { loadPlugins } from './services/plugin-loader'
import { container, Tokens } from './container-setup'
import { prisma, setIsolationGetters } from '@dotcms/db'
import { logger } from './utils/logger'

export async function bootstrap(): Promise<void> {
  await loadSecrets()
  validateEnv()

  await initCache()
  const queue = await initQueue()
  await queue.init()
  queue.start()

  // 注册运行时服务到 DI 容器
  container.registerInstance(Tokens.cache, getCache())
  container.registerInstance(Tokens.redis, getRedisClient())

  // Prisma 租户+站点隔离
  const { getCurrentTenantId } = await import('./middleware/tenant')
  const { getCurrentSiteId } = await import('./services/multi-site')
  setIsolationGetters(getCurrentTenantId, getCurrentSiteId)
  logger.info('[Prisma] 租户+站点隔离扩展已注册')

  startCleanupScheduler()

  const { startViewSync } = await import('./services/views-sync')
  startViewSync()

  const { startScheduledPublish } = await import('./services/scheduled-publish')
  startScheduledPublish()

  eventBus.on(HookEvents.ARTICLE_DELETE, 'cache-clear', async (data: Record<string, unknown>) => {
    await getCache().delete('sitemap')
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
    logger.warn('[Search] 搜索引擎初始化跳过:', errorMessage(err))
  }

  logger.info('🚀 DotCMS v3 全部子系统已就绪')
}
