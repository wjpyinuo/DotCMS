import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../middleware/auth'

export const linkRoutes = new Hono()
  .get('/', async (c) => {
    const { prisma } = await import('@dotcms/db')
    const links = await prisma.link.findMany({ where: { status: 1 }, orderBy: { sortOrder: 'asc' } })
    return c.json({ code: 200, data: links })
  })
  .get('/all', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const links = await prisma.link.findMany({ orderBy: { sortOrder: 'asc' } })
    return c.json({ code: 200, data: links })
  })
  .post('/', authGuard, requirePermission('link:manage'),
    zValidator('json', z.object({ name: z.string().min(1), url: z.string().url(), logo: z.string().optional(), sortOrder: z.number().optional() })),
    async (c) => {
      const { prisma } = await import('@dotcms/db')
      const link = await prisma.link.create({ data: c.req.valid('json') as any })
      return c.json({ code: 201, message: '创建成功', data: link }, 201)
    }
  )
  .put('/:id', authGuard, requirePermission('link:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const link = await prisma.link.update({ where: { id: c.req.param('id') }, data: await c.req.json() })
    return c.json({ code: 200, message: '更新成功', data: link })
  })
  .delete('/:id', authGuard, requirePermission('link:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.link.delete({ where: { id: c.req.param('id') } })
    return c.json({ code: 200, message: '删除成功' })
  })
