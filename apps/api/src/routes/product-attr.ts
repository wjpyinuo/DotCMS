import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../middleware/auth'

export const productAttrRoutes = new Hono()
  .get('/', async (c) => {
    const { prisma } = await import('@dotcms/db')
    const attrs = await prisma.productAttribute.findMany({ orderBy: { sortOrder: 'asc' } })
    return c.json({ code: 200, data: attrs })
  })
  .post('/', authGuard, requirePermission('product:manage'),
    zValidator('json', z.object({ name: z.string().min(1), type: z.string().default('text'), options: z.array(z.string()).optional(), sortOrder: z.number().default(0) })),
    async (c) => {
      const { prisma } = await import('@dotcms/db')
      const body = c.req.valid('json')
      const attr = await prisma.productAttribute.create({ data: { ...body, options: JSON.stringify(body.options ?? []) } })
      return c.json({ code: 201, message: '创建成功', data: attr }, 201)
    }
  )
  .put('/:id', authGuard, requirePermission('product:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const body = await c.req.json()
    if (body.options) body.options = JSON.stringify(body.options)
    const attr = await prisma.productAttribute.update({ where: { id: c.req.param('id') }, data: body })
    return c.json({ code: 200, message: '更新成功', data: attr })
  })
  .delete('/:id', authGuard, requirePermission('product:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.productAttribute.delete({ where: { id: c.req.param('id') } })
    return c.json({ code: 200, message: '删除成功' })
  })
