import { DEFAULT_PAGE_SIZE } from '../../config/constants'
import { Hono } from 'hono'
import { authGuard, optionalAuth, requirePermission } from '../../middleware/auth'
import { AppError } from '../../utils/errors'
import { customerServiceRepository } from '../../repositories/customer-service.repository'

export const customerServiceRoutes = new Hono()
  .post('/session', optionalAuth, async (c) => {
    const user = c.get('user')
    const body = await c.req.json()
    const session = await customerServiceRepository.createSession({
      visitorName: body.visitorName || '访客',
      visitorIp: c.req.header('x-forwarded-for') || '',
      userId: user?.id,
    })
    return c.json({ code: 201, data: session }, 201)
  })
  .post('/session/:sessionId/message', optionalAuth, async (c) => {
    const { content, msgType } = await c.req.json()
    const user = c.get('user')
    const message = await customerServiceRepository.createMessage({
      sessionId: c.req.param('sessionId'),
      sender: user ? 'user' : 'visitor',
      content,
      msgType: msgType || 'text',
    })
    return c.json({ code: 201, data: message }, 201)
  })
  .get('/session/:sessionId/messages', optionalAuth, async (c) => {
    const messages = await customerServiceRepository.findMessages(c.req.param('sessionId'), 100)
    return c.json({ code: 200, data: messages })
  })
  .post('/session/:sessionId/close', optionalAuth, async (c) => {
    await customerServiceRepository.closeSession(c.req.param('sessionId'))
    return c.json({ code: 200, message: '会话已关闭' })
  })
  .get('/sessions', authGuard, requirePermission('cs:manage'), async (c) => {
    const page = Number(c.req.query('page') ?? 1)
    const status = c.req.query('status') ? Number(c.req.query('status')) : undefined
    const where: Record<string, unknown> = {}
    if (status !== undefined) where.status = status
    const [items, total] = await Promise.all([
      customerServiceRepository.findSessions(where, (page - 1) * 20, 20),
      customerServiceRepository.countSessions(where),
    ])
    return c.json({ code: 200, data: { items, pagination: { page, pageSize: DEFAULT_PAGE_SIZE, total, totalPages: Math.ceil(total / DEFAULT_PAGE_SIZE) } } })
  })
  .get('/providers', async (c) => {
    const providers = [
      { key: 'mimo', name: '小米 MiMo', enabled: !!process.env.MIMO_API_KEY },
      { key: 'tongyi', name: '通义千问', enabled: !!process.env.TONGYI_API_KEY },
      { key: 'deepseek', name: 'DeepSeek', enabled: !!process.env.DEEPSEEK_API_KEY },
    ].filter(p => p.enabled)
    return c.json({ code: 200, data: providers })
  })
