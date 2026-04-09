import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, optionalAuth, requirePermission } from '../middleware/auth'
import { AppError } from '../utils/errors'

export const inquiryRoutes = new Hono()
  .post('/', optionalAuth, zValidator('json', z.object({
    name: z.string().min(1), phone: z.string().min(1), email: z.string().email().optional(),
    company: z.string().optional(), content: z.string().min(1), articleId: z.string().uuid().optional(),
  })), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    const body = c.req.valid('json')
    const inquiry = await prisma.inquiry.create({ data: { ...body, userId: user?.id } })
    return c.json({ code: 201, message: '提交成功', data: inquiry }, 201)
  })
  .get('/', authGuard, requirePermission('inquiry:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const page = Number(c.req.query('page') ?? 1)
    const status = c.req.query('status') ? Number(c.req.query('status')) : undefined
    const where: any = {}
    if (status !== undefined) where.status = status
    const [items, total] = await Promise.all([
      prisma.inquiry.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 20, take: 20 }),
      prisma.inquiry.count({ where }),
    ])
    return c.json({ code: 200, data: { items, pagination: { page, pageSize: 20, total, totalPages: Math.ceil(total / 20) } } })
  })
  .get('/my', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    const items = await prisma.inquiry.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' } })
    return c.json({ code: 200, data: items })
  })
  .put('/:id/reply', authGuard, requirePermission('inquiry:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const { reply } = await c.req.json()
    const inquiry = await prisma.inquiry.update({ where: { id: c.req.param('id') }, data: { reply, repliedAt: new Date(), status: 1 } })
    return c.json({ code: 200, message: '回复成功', data: inquiry })
  })
  .delete('/:id', authGuard, requirePermission('inquiry:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.inquiry.delete({ where: { id: c.req.param('id') } })
    return c.json({ code: 200, message: '删除成功' })
  })
