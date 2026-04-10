import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../middleware/auth'
import { getService } from '../../container-setup'
const formService = getService<any>('formService')

export const formRoutes = new Hono()
  .get('/', authGuard, requirePermission('form:manage'), async (c) => {
    const forms = await formService.list()
    return c.json({ code: 200, data: forms })
  })
  .post('/', authGuard, requirePermission('form:manage'),
    zValidator('json', z.object({ name: z.string().min(1), slug: z.string().min(1), fields: z.array(z.any()), description: z.string().optional() })),
    async (c) => {
      const body = c.req.valid('json')
      const form = await formService.create(body)
      return c.json({ code: 201, message: '创建成功', data: form }, 201)
    }
  )
  .put('/:id', authGuard, requirePermission('form:manage'), async (c) => {
    const body = await c.req.json()
    const form = await formService.update(c.req.param('id'), body)
    return c.json({ code: 200, message: '更新成功', data: form })
  })
  .delete('/:id', authGuard, requirePermission('form:manage'), async (c) => {
    await formService.delete(c.req.param('id'))
    return c.json({ code: 200, message: '删除成功' })
  })
  .post('/:slug/submit', async (c) => {
    const slug = c.req.param('slug')
    const data = await c.req.json()
    const submission = await formService.submit(slug, data)
    return c.json({ code: 201, message: '提交成功', data: submission }, 201)
  })
  .get('/:id/submissions', authGuard, requirePermission('form:manage'), async (c) => {
    const page = Number(c.req.query('page') ?? 1)
    const result = await formService.listSubmissions(c.req.param('id'), page)
    return c.json({ code: 200, data: result })
  })
