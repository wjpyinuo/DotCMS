import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { ulidSchema } from '@dotcms/shared/schemas'
import { authGuard, optionalAuth, requirePermission } from '../../middleware/auth'
import { getService } from '../../container-setup'
const inquiryService = getService('inquiryService')

export const inquiryRoutes = new Hono()
  .post('/', optionalAuth, zValidator('json', z.object({
    name: z.string().min(1), phone: z.string().min(1), email: z.string().email().optional(),
    company: z.string().optional(), content: z.string().min(1), articleId: ulidSchema.optional(),
  })), async (c) => {
    const user = c.get('user')
    const body = c.req.valid('json')
    const inquiry = await inquiryService.create(user?.id, body)
    return c.json({ code: 201, message: '提交成功', data: inquiry }, 201)
  })
  .get('/', authGuard, requirePermission('inquiry:manage'), async (c) => {
    const page = Number(c.req.query('page') ?? 1)
    const status = c.req.query('status') ? Number(c.req.query('status')) : undefined
    const result = await inquiryService.list(page, status)
    return c.json({ code: 200, data: result })
  })
  .get('/my', authGuard, async (c) => {
    const user = c.get('user')
    const items = await inquiryService.listByUser(user.id)
    return c.json({ code: 200, data: items })
  })
  .put('/:id/reply', authGuard, requirePermission('inquiry:manage'), async (c) => {
    const { reply } = await c.req.json()
    const inquiry = await inquiryService.reply(c.req.param('id'), reply)
    return c.json({ code: 200, message: '回复成功', data: inquiry })
  })
  .delete('/:id', authGuard, requirePermission('inquiry:manage'), async (c) => {
    await inquiryService.delete(c.req.param('id'))
    return c.json({ code: 200, message: '删除成功' })
  })
