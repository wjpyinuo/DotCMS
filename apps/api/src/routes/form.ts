import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../middleware/auth'
import { AppError } from '../utils/errors'
import { formRepository } from '../repositories/form.repository'

export const formRoutes = new Hono()
  .get('/', authGuard, requirePermission('form:manage'), async (c) => {
    const forms = await formRepository.findMany()
    return c.json({ code: 200, data: forms })
  })
  .post('/', authGuard, requirePermission('form:manage'),
    zValidator('json', z.object({ name: z.string().min(1), slug: z.string().min(1), fields: z.array(z.any()), description: z.string().optional() })),
    async (c) => {
      const body = c.req.valid('json')
      const form = await formRepository.create({ ...body, fields: JSON.stringify(body.fields) })
      return c.json({ code: 201, message: '创建成功', data: form }, 201)
    }
  )
  .put('/:id', authGuard, requirePermission('form:manage'), async (c) => {
    const body = await c.req.json()
    const form = await formRepository.update(c.req.param('id'), body)
    return c.json({ code: 200, message: '更新成功', data: form })
  })
  .delete('/:id', authGuard, requirePermission('form:manage'), async (c) => {
    await formRepository.delete(c.req.param('id'))
    return c.json({ code: 200, message: '删除成功' })
  })
  .post('/:slug/submit', async (c) => {
    const slug = c.req.param('slug')
    const data = await c.req.json()
    const form = await formRepository.findBySlug(slug)
    if (!form) throw AppError.notFound('表单不存在')
    const submission = await formRepository.createSubmission({ formId: form.id, data: JSON.stringify(data) })
    return c.json({ code: 201, message: '提交成功', data: submission }, 201)
  })
  .get('/:id/submissions', authGuard, requirePermission('form:manage'), async (c) => {
    const page = Number(c.req.query('page') ?? 1)
    const [items, total] = await Promise.all([
      formRepository.findSubmissions(c.req.param('id'), (page - 1) * 20, 20),
      formRepository.countSubmissions(c.req.param('id')),
    ])
    return c.json({ code: 200, data: { items, pagination: { page, pageSize: 20, total, totalPages: Math.ceil(total / 20) } } })
  })
