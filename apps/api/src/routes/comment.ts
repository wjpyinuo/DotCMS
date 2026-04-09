import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, optionalAuth, requirePermission } from '../middleware/auth'
import { AppError } from '../utils/errors'

export const commentRoutes = new Hono()
  .get('/article/:articleId', optionalAuth, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const { articleId } = c.req.param()
    const page = Number(c.req.query('page') ?? 1)
    const pageSize = 20
    const where: any = { articleId, status: 1 }

    const [items, total] = await Promise.all([
      prisma.comment.findMany({
        where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize,
        include: { user: { select: { id: true, nickname: true, avatar: true } } },
      }),
      prisma.comment.count({ where }),
    ])
    return c.json({ code: 200, data: { items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } } })
  })
  .post('/', authGuard, zValidator('json', z.object({ articleId: z.string().uuid(), content: z.string().min(1).max(2000), parentId: z.string().uuid().optional() })),
    async (c) => {
      const { prisma } = await import('@dotcms/db')
      const user = c.get('user')
      const body = c.req.valid('json')
      const comment = await prisma.comment.create({
        data: { ...body, userId: user.id },
        include: { user: { select: { id: true, nickname: true, avatar: true } } },
      })
      return c.json({ code: 201, message: '评论成功', data: comment }, 201)
    }
  )
  .get('/', authGuard, requirePermission('comment:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const page = Number(c.req.query('page') ?? 1)
    const status = c.req.query('status') ? Number(c.req.query('status')) : undefined
    const where: any = {}
    if (status !== undefined) where.status = status

    const [items, total] = await Promise.all([
      prisma.comment.findMany({
        where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 20, take: 20,
        include: { user: { select: { nickname: true } }, article: { select: { title: true } } },
      }),
      prisma.comment.count({ where }),
    ])
    return c.json({ code: 200, data: { items, pagination: { page, pageSize: 20, total, totalPages: Math.ceil(total / 20) } } })
  })
  .put('/:id/review', authGuard, requirePermission('comment:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const { status } = await c.req.json()
    await prisma.comment.update({ where: { id: c.req.param('id') }, data: { status } })
    return c.json({ code: 200, message: '审核完成' })
  })
  .delete('/:id', authGuard, requirePermission('comment:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.comment.delete({ where: { id: c.req.param('id') } })
    return c.json({ code: 200, message: '删除成功' })
  })
