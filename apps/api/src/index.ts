/**
 * 服务启动入口
 */
import { serve } from '@hono/node-server'
import app from './app'
import { logger } from './utils/logger'

const port = Number(process.env.PORT) || 3000

logger.info(`🚀 DotCMS v3 API 启动 - http://localhost:${port}`)
logger.info(`📖 健康检查 - http://localhost:${port}/health`)

serve({ fetch: app.fetch, port })

// 优雅关闭
process.on('SIGTERM', () => {
  logger.info('收到 SIGTERM，正在关闭...')
  process.exit(0)
})

process.on('SIGINT', () => {
  logger.info('收到 SIGINT，正在关闭...')
  process.exit(0)
})
