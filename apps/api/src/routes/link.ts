import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../middleware/auth'
import { linkRepository } from '../repositories/link.repository'

export const linkRoutes = new Hono()
  .get('/', async (c) => {
    const links = await linkRepository.findMany({ status: 1 }, 0, 100)
    return c.json({ code: 200, data: links })
  })
  .get('/all', authGuard, async (c) => {
    const links = await linkRepository.findMany({}, 0, 100)
    return c.json({ code: 200, data: links })
  })
  .post('/', authGuard, requirePermission('link:manage'),
    zValidator('json', z.object({ name: z.string().min(1), url: z.string().url(), logo: z.string().optional(), sortOrder: z.number().optional() })),
    async (c) => {
      const link = await linkRepository.create(c.req.valid('json'))
      return c.json({ code: 201, message: '创建成功', data: link }, 201)
    }
  )
  .put('/:id', authGuard, requirePermission('link:manage'), async (c) => {
    const link = await linkRepository.update(c.req.param('id'), await c.req.json())
    return c.json({ code: 200, message: '更新成功', data: link })
  })
  .delete('/:id', authGuard, requirePermission('link:manage'), async (c) => {
    await linkRepository.delete(c.req.param('id'))
    return c.json({ code: 200, message: '删除成功' })
  })
