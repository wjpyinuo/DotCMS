import { Hono } from 'hono'
import { authGuard, optionalAuth, requirePermission } from '../middleware/auth'
import { AppError } from '../utils/errors'

export const customerServiceRoutes = new Hono()
  // 创建会话
  .post('/session', optionalAuth, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    const body = await c.req.json()
    const session = await prisma.customerServiceSession.create({
      data: { visitorName: body.visitorName || '访客', visitorIp: c.req.header('x-forwarded-for') || '', userId: user?.id },
    })
    return c.json({ code: 201, data: session }, 201)
  })
  // 发送消息
  .post('/session/:sessionId/message', optionalAuth, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const { content, msgType } = await c.req.json()
    const user = c.get('user')
    const message = await prisma.customerServiceMessage.create({
      data: { sessionId: c.req.param('sessionId'), sender: user ? 'user' : 'visitor', content, msgType: msgType || 'text' },
    })
    return c.json({ code: 201, data: message }, 201)
  })
  // 获取消息
  .get('/session/:sessionId/messages', optionalAuth, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const messages = await prisma.customerServiceMessage.findMany({
      where: { sessionId: c.req.param('sessionId') },
      orderBy: { createdAt: 'asc' },
      take: 100,
    })
    return c.json({ code: 200, data: messages })
  })
  // 关闭会话
  .post('/session/:sessionId/close', optionalAuth, async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.customerServiceSession.update({ where: { id: c.req.param('sessionId') }, data: { status: 2, closedAt: new Date() } })
    return c.json({ code: 200, message: '会话已关闭' })
  })
  // 管理 — 列表
  .get('/sessions', authGuard, requirePermission('cs:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const page = Number(c.req.query('page') ?? 1)
    const status = c.req.query('status') ? Number(c.req.query('status')) : undefined
    const where: any = {}
    if (status !== undefined) where.status = status
    const [items, total] = await Promise.all([
      prisma.customerServiceSession.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 20, take: 20, include: { _count: { select: { messages: true } } } }),
      prisma.customerServiceSession.count({ where }),
    ])
    return c.json({ code: 200, data: { items, pagination: { page, pageSize: 20, total, totalPages: Math.ceil(total / 20) } } })
  })
  // AI 提供商列表
  .get('/providers', async (c) => {
    const providers = [
      { key: 'mimo', name: '小米 MiMo', enabled: !!process.env.MIMO_API_KEY },
      { key: 'tongyi', name: '通义千问', enabled: !!process.env.TONGYI_API_KEY },
      { key: 'deepseek', name: 'DeepSeek', enabled: !!process.env.DEEPSEEK_API_KEY },
    ].filter(p => p.enabled)
    return c.json({ code: 200, data: providers })
  })
