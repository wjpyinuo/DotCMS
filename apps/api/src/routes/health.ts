/**
 * 健康检查路由
 *
 * GET /health        — 基础存活检查（liveness）
 * GET /health/ready  — 就绪检查（readiness）：DB + Redis + Queue
 */
import { Hono } from 'hono'
import { errorMessage } from '../utils/errors'
import { getRedisClient } from '../services/cache'
import { getQueue } from '../services/queue'
import { systemRepository } from '../repositories/system.repository'

export const healthRoutes = new Hono()
  .get('/', (c) => {
    return c.json({
      code: 200,
      status: 'healthy',
      version: '4.0.0',
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      memory: {
        rss: Math.round(process.memoryUsage().rss / 1024 / 1024),
        heapUsed: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        heapTotal: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
      },
    })
  })

  .get('/ready', async (c) => {
    const checks: Record<string, { status: string; latency?: number; error?: string }> = {}
    let allHealthy = true

    // 数据库检查
    try {
      const start = Date.now()
      await systemRepository.ping()
      checks.db = { status: 'ok', latency: Date.now() - start }
    } catch (err: unknown) {
      checks.db = { status: 'error', error: errorMessage(err) }
      allHealthy = false
    }

    // Redis 检查
    const redis = getRedisClient()
    if (redis) {
      try {
        const start = Date.now()
        await redis.ping()
        checks.redis = { status: 'ok', latency: Date.now() - start }
      } catch (err: unknown) {
        checks.redis = { status: 'error', error: errorMessage(err) }
        allHealthy = false
      }
    } else {
      checks.redis = { status: 'not_configured' }
    }

    // 队列检查
    try {
      const queue = getQueue()
      const stats = queue.getStats ? await queue.getStats() : null
      checks.queue = {
        status: 'ok',
        ...(stats ? { pending: stats.pending, processing: stats.processing, deadLetter: stats.deadLetter } : {}),
      }
    } catch (err: unknown) {
      checks.queue = { status: 'error', error: errorMessage(err) }
    }

    return c.json({
      code: allHealthy ? 200 : 503,
      status: allHealthy ? 'ready' : 'degraded',
      checks,
    }, allHealthy ? 200 : 503)
  })
