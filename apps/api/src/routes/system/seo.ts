import { DEFAULT_PAGE_SIZE } from '../../config/constants'
import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../../middleware/auth'
import { seoRepository } from '../../repositories/seo.repository'

export const seoRoutes = new Hono()
  .get('/redirects', authGuard, requirePermission('seo:manage'), async (c) => {
    const page = Number(c.req.query('page') ?? 1)
    const where = {}
    const [items, total] = await Promise.all([
      seoRepository.findRedirects(where, (page - 1) * 20, 20),
      seoRepository.countRedirects(where),
    ])
    return c.json({ code: 200, data: { items, pagination: { page, pageSize: DEFAULT_PAGE_SIZE, total, totalPages: Math.ceil(total / DEFAULT_PAGE_SIZE) } } })
  })
  .post('/redirects', authGuard, requirePermission('seo:manage'),
    zValidator('json', z.object({ source: z.string().min(1), target: z.string().min(1), statusCode: z.number().default(301) })),
    async (c) => {
      const body = c.req.valid('json')
      const r = await seoRepository.createRedirect({ fromPath: body.source, toPath: body.target, statusCode: body.statusCode })
      return c.json({ code: 201, message: '创建成功', data: r }, 201)
    }
  )
  .put('/redirects/:id', authGuard, requirePermission('seo:manage'), async (c) => {
    const r = await seoRepository.updateRedirect(c.req.param('id'), await c.req.json())
    return c.json({ code: 200, message: '更新成功', data: r })
  })
  .delete('/redirects/:id', authGuard, requirePermission('seo:manage'), async (c) => {
    await seoRepository.deleteRedirect(c.req.param('id'))
    return c.json({ code: 200, message: '删除成功' })
  })
