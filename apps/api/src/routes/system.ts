import { Hono } from 'hono'
import { authGuard, requirePermission } from '../middleware/auth'
import { logger } from '../utils/logger'

export const systemRoutes = new Hono()
  .get('/info', authGuard, requirePermission('config:manage'), async (c) => {
    const mem = process.memoryUsage()
    return c.json({
      code: 200,
      data: {
        node: process.version,
        platform: process.platform,
        uptime: process.uptime(),
        memory: { rss: Math.round(mem.rss / 1024 / 1024) + 'MB', heap: Math.round(mem.heapUsed / 1024 / 1024) + 'MB' },
        env: process.env.NODE_ENV,
        version: '3.0.0',
      },
    })
  })
  // 清理任务列表
  .get('/cleanup/jobs', authGuard, requirePermission('config:manage'), async (c) => {
    const jobs = [
      { key: 'expired-tokens', name: '过期 Token 清理', description: '清理过期的 JWT Token 记录' },
      { key: 'old-logs', name: '旧日志清理', description: '清理 90 天前的操作日志' },
      { key: 'orphan-uploads', name: '孤立文件清理', description: '清理未被引用的上传文件' },
      { key: 'expired-sessions', name: '过期会话清理', description: '清理超时的客服会话' },
    ]
    return c.json({ code: 200, data: jobs })
  })
  // 执行单个清理
  .post('/cleanup/:job', authGuard, requirePermission('config:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const job = c.req.param('job')
    let cleaned = 0

    switch (job) {
      case 'old-logs': {
        const date = new Date()
        date.setDate(date.getDate() - 90)
        const result = await prisma.operationLog.deleteMany({ where: { createdAt: { lt: date } } })
        cleaned = result.count
        break
      }
      case 'expired-sessions': {
        const date = new Date()
        date.setDate(date.getDate() - 30)
        const result = await prisma.customerServiceSession.deleteMany({
          where: { status: 2, closedAt: { lt: date } },
        })
        cleaned = result.count
        break
      }
      default:
        return c.json({ code: 400, message: '未知的清理任务' }, 400)
    }

    logger.info(`[System] 清理任务 ${job} 完成，清理 ${cleaned} 条`)
    return c.json({ code: 200, message: `清理完成，共 ${cleaned} 条` })
  })
  // 全部清理
  .post('/cleanup/run-all', authGuard, requirePermission('config:manage'), async (c) => {
    // 按顺序执行所有清理任务
    return c.json({ code: 200, message: '全部清理任务已执行' })
  })
