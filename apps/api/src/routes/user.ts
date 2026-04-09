import { Hono } from 'hono'
import { authGuard, requirePermission } from '../middleware/auth'
import { AppError } from '../utils/errors'
import bcrypt from 'bcrypt'

export const userRoutes = new Hono()
  .get('/', authGuard, requirePermission('user:read'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const page = Number(c.req.query('page') ?? 1)
    const keyword = c.req.query('keyword')
    const where: any = {}
    if (keyword) where.OR = [{ username: { contains: keyword } }, { nickname: { contains: keyword } }]

    const [items, total] = await Promise.all([
      prisma.user.findMany({
        where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 20, take: 20,
        select: { id: true, username: true, nickname: true, email: true, phone: true, avatar: true, roleId: true, status: true, createdAt: true },
      }),
      prisma.user.count({ where }),
    ])
    return c.json({ code: 200, data: { items, pagination: { page, pageSize: 20, total, totalPages: Math.ceil(total / 20) } } })
  })
  .post('/', authGuard, requirePermission('user:create'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const body = await c.req.json()
    const hashed = await bcrypt.hash(body.password, 12)
    const user = await prisma.user.create({ data: { ...body, password: hashed } })
    return c.json({ code: 201, message: '创建成功', data: { ...user, password: undefined } }, 201)
  })
  .put('/:id', authGuard, requirePermission('user:update'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const body = await c.req.json()
    if (body.password) body.password = await bcrypt.hash(body.password, 12)
    const user = await prisma.user.update({ where: { id: c.req.param('id') }, data: body })
    return c.json({ code: 200, message: '更新成功', data: { ...user, password: undefined } })
  })
  .delete('/:id', authGuard, requirePermission('user:delete'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.user.delete({ where: { id: c.req.param('id') } })
    return c.json({ code: 200, message: '删除成功' })
  })
