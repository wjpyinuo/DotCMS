import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../middleware/auth'
import { AppError } from '../utils/errors'

export const navigationRoutes = new Hono()
  .get('/', async (c) => {
    const { prisma } = await import('@dotcms/db')
    const navs = await prisma.navigation.findMany({ orderBy: { createdAt: 'asc' } })
    return c.json({ code: 200, data: navs })
  })
  .post('/', authGuard, requirePermission('navigation:manage'),
    zValidator('json', z.object({ name: z.string().min(1), location: z.enum(['header', 'footer']), items: z.array(z.any()).default([]) })),
    async (c) => {
      const { prisma } = await import('@dotcms/db')
      const body = c.req.valid('json')
      const nav = await prisma.navigation.create({ data: { ...body, items: JSON.stringify(body.items) } })
      return c.json({ code: 201, message: '创建成功', data: nav }, 201)
    }
  )
  .put('/:id', authGuard, requirePermission('navigation:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const body = await c.req.json()
    const nav = await prisma.navigation.update({ where: { id: c.req.param('id') }, data: { ...body, items: body.items ? JSON.stringify(body.items) : undefined } })
    return c.json({ code: 200, message: '更新成功', data: nav })
  })
  .delete('/:id', authGuard, requirePermission('navigation:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.navigation.delete({ where: { id: c.req.param('id') } })
    return c.json({ code: 200, message: '删除成功' })
  })
