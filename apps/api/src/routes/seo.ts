import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../middleware/auth'

export const seoRoutes = new Hono()
  .get('/redirects', authGuard, requirePermission('seo:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const page = Number(c.req.query('page') ?? 1)
    const [items, total] = await Promise.all([
      prisma.redirect.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * 20, take: 20 }),
      prisma.redirect.count(),
    ])
    return c.json({ code: 200, data: { items, pagination: { page, pageSize: 20, total, totalPages: Math.ceil(total / 20) } } })
  })
  .post('/redirects', authGuard, requirePermission('seo:manage'),
    zValidator('json', z.object({ source: z.string().min(1), target: z.string().min(1), statusCode: z.number().default(301) })),
    async (c) => {
      const { prisma } = await import('@dotcms/db')
      const r = await prisma.redirect.create({ data: c.req.valid('json') })
      return c.json({ code: 201, message: '创建成功', data: r }, 201)
    }
  )
  .put('/redirects/:id', authGuard, requirePermission('seo:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const r = await prisma.redirect.update({ where: { id: c.req.param('id') }, data: await c.req.json() })
    return c.json({ code: 200, message: '更新成功', data: r })
  })
  .delete('/redirects/:id', authGuard, requirePermission('seo:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.redirect.delete({ where: { id: c.req.param('id') } })
    return c.json({ code: 200, message: '删除成功' })
  })
