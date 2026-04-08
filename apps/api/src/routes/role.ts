import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../middleware/auth'

export const roleRoutes = new Hono()
  .get('/', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const roles = await prisma.role.findMany({ orderBy: { createdAt: 'asc' } })
    return c.json({ code: 200, data: roles })
  })
  .post('/', authGuard, requirePermission('role:create'),
    zValidator('json', z.object({ name: z.string().min(1), slug: z.string().min(1), permissions: z.array(z.string()).default([]) })),
    async (c) => {
      const { prisma } = await import('@dotcms/db')
      const body = c.req.valid('json')
      const role = await prisma.role.create({ data: { ...body, permissions: JSON.stringify(body.permissions) } })
      return c.json({ code: 201, message: '创建成功', data: role }, 201)
    }
  )
  .put('/:id', authGuard, requirePermission('role:update'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const body = await c.req.json()
    if (body.permissions) body.permissions = JSON.stringify(body.permissions)
    const role = await prisma.role.update({ where: { id: c.req.param('id') }, data: body })
    return c.json({ code: 200, message: '更新成功', data: role })
  })
  .delete('/:id', authGuard, requirePermission('role:delete'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const role = await prisma.role.findUnique({ where: { id: c.req.param('id') } })
    if (role?.isSystem) return c.json({ code: 400, message: '系统角色不能删除' }, 400)
    await prisma.role.delete({ where: { id: c.req.param('id') } })
    return c.json({ code: 200, message: '删除成功' })
  })
