/**
 * 健康检查路由
 */
import { Hono } from 'hono'

export const healthRoutes = new Hono()
  .get('/', (c) => {
    return c.json({
      code: 200,
      status: 'healthy',
      version: '3.0.0',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      memory: process.memoryUsage(),
    })
  })
  .get('/ready', async (c) => {
    try {
      const { prisma } = await import('@dotcms/db')
      await prisma.$queryRaw`SELECT 1`
      return c.json({ code: 200, status: 'ready' })
    } catch {
      return c.json({ code: 503, status: 'not_ready' }, 503)
    }
  })
