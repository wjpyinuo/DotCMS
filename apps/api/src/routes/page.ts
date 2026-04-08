import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { createPageSchema, uuidParamSchema, paginationSchema } from '@dotcms/shared/schemas'
import { authGuard, optionalAuth, requirePermission } from '../middleware/auth'
import { AppError } from '../utils/errors'

export const pageRoutes = new Hono()
  .get('/', optionalAuth, zValidator('query', paginationSchema), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const { page, pageSize } = c.req.valid('query')
    const where: any = { status: 1 }

    const [items, total] = await Promise.all([
      prisma.page.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      prisma.page.count({ where }),
    ])
    return c.json({ code: 200, data: { items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } } })
  })

  .get('/:id', optionalAuth, zValidator('param', uuidParamSchema), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const page = await prisma.page.findUnique({ where: { id: c.req.valid('param').id } })
    if (!page) throw AppError.notFound('页面不存在')
    return c.json({ code: 200, data: page })
  })

  .post('/', authGuard, requirePermission('page:create'), zValidator('json', createPageSchema), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const body = c.req.valid('json')
    const page = await prisma.page.create({
      data: { ...body, slug: body.slug ?? body.title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-') },
    })
    return c.json({ code: 201, message: '创建成功', data: page }, 201)
  })

  .put('/:id', authGuard, requirePermission('page:update'),
    zValidator('param', uuidParamSchema), async (c) => {
      const { prisma } = await import('@dotcms/db')
      const body = await c.req.json()
      const page = await prisma.page.update({ where: { id: c.req.valid('param').id }, data: body })
      return c.json({ code: 200, message: '更新成功', data: page })
    }
  )

  .delete('/:id', authGuard, requirePermission('page:delete'),
    zValidator('param', uuidParamSchema), async (c) => {
      const { prisma } = await import('@dotcms/db')
      await prisma.page.delete({ where: { id: c.req.valid('param').id } })
      return c.json({ code: 200, message: '删除成功' })
    }
  )
