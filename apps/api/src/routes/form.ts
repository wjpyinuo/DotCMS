import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../middleware/auth'
import { AppError } from '../utils/errors'

export const formRoutes = new Hono()
  .get('/', authGuard, requirePermission('form:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const forms = await prisma.form.findMany({ orderBy: { createdAt: 'desc' } })
    return c.json({ code: 200, data: forms })
  })
  .post('/', authGuard, requirePermission('form:manage'),
    zValidator('json', z.object({ name: z.string().min(1), slug: z.string().min(1), fields: z.array(z.any()), description: z.string().optional() })),
    async (c) => {
      const { prisma } = await import('@dotcms/db')
      const body = c.req.valid('json')
      const form = await prisma.form.create({ data: { ...body, fields: JSON.stringify(body.fields) } as any })
      return c.json({ code: 201, message: '创建成功', data: form }, 201)
    }
  )
  .put('/:id', authGuard, requirePermission('form:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const body = await c.req.json()
    const form = await prisma.form.update({ where: { id: c.req.param('id') }, data: body })
    return c.json({ code: 200, message: '更新成功', data: form })
  })
  .delete('/:id', authGuard, requirePermission('form:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.form.delete({ where: { id: c.req.param('id') } })
    return c.json({ code: 200, message: '删除成功' })
  })
  .post('/:slug/submit', async (c) => {
    const { prisma } = await import('@dotcms/db')
    const slug = c.req.param('slug')
    const data = await c.req.json()
    const form = await prisma.form.findUnique({ where: { slug } })
    if (!form) throw AppError.notFound('表单不存在')
    const submission = await prisma.formSubmission.create({ data: { formId: form.id, data: JSON.stringify(data) } })
    return c.json({ code: 201, message: '提交成功', data: submission }, 201)
  })
  .get('/:id/submissions', authGuard, requirePermission('form:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const page = Number(c.req.query('page') ?? 1)
    const [items, total] = await Promise.all([
      prisma.formSubmission.findMany({ where: { formId: c.req.param('id') }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 20, take: 20 }),
      prisma.formSubmission.count({ where: { formId: c.req.param('id') } }),
    ])
    return c.json({ code: 200, data: { items, pagination: { page, pageSize: 20, total, totalPages: Math.ceil(total / 20) } } })
  })
