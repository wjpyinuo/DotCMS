/**
 * 服务启动入口 — 带优雅关闭
 *
 * tracing.ts 必须最先加载（OTel 要求 monkey-patch 在其他 import 之前）
 */
import './tracing'
import { serve } from '@hono/node-server'
import app from './app'
import { logger } from './utils/logger'

const port = Number(process.env.PORT) || 3000

logger.info(`🚀 DotCMS v3 API 启动 - http://localhost:${port}`)
logger.info(`📖 健康检查 - http://localhost:${port}/health`)

const server = serve({ fetch: app.fetch, port }, (info) => {
  logger.info(`✅ 服务器已就绪: ${info.address}:${info.port}`)
})

// 优雅关闭
let isShuttingDown = false

async function gracefulShutdown(signal: string) {
  if (isShuttingDown) return
  isShuttingDown = true
  logger.info(`收到 ${signal}，开始优雅关闭...`)

  const deadline = setTimeout(() => {
    logger.error('优雅关闭超时（15s），强制退出')
    process.exit(1)
  }, 15_000)
  deadline.unref()

  try {
    // 1. 停止接受新连接
    server.close(() => logger.info('HTTP 服务器已关闭'))

    // 2. 停止队列工作者
    try {
      const { getQueue } = await import('./services/queue')
      const queue = getQueue()
      await queue.stop()
      logger.info('任务队列已停止')
    } catch (err) {
      logger.warn('队列关闭异常:', err)
    }

    // 3. 断开 Prisma
    try {
      const { prisma } = await import('@dotcms/db')
      await prisma.$disconnect()
      logger.info('Prisma 已断开')
    } catch (err) {
      logger.warn('Prisma 断开异常:', err)
    }

    // 4. 断开 Redis
    try {
      const { getRedisClient } = await import('./services/cache')
      const redis = getRedisClient()
      if (redis) {
        await redis.quit()
        logger.info('Redis 已断开')
      }
    } catch (err) {
      logger.warn('Redis 断开异常:', err)
    }

    clearTimeout(deadline)
    logger.info('✅ 优雅关闭完成')
    process.exit(0)
  } catch (err) {
    logger.error('优雅关闭出错:', err)
    process.exit(1)
  }
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'))
process.on('SIGINT', () => gracefulShutdown('SIGINT'))

// 未捕获异常兜底
process.on('uncaughtException', (err) => {
  logger.error('未捕获异常:', err)
  gracefulShutdown('uncaughtException')
})
process.on('unhandledRejection', (reason) => {
  logger.error('未处理的 Promise 拒绝:', reason)
})
