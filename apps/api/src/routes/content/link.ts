import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../../middleware/auth'
import { getService } from '../../container-setup'
import { cacheGuard } from '../../services/cache-guard'
const linkService = getService('linkService')

export const linkRoutes = new Hono()
  .get('/', async (c) => {
    const links = await cacheGuard.remember('links:active', 600, () => linkService.list(1))
    return c.json({ code: 200, data: links })
  })
  .get('/all', authGuard, async (c) => {
    const links = await linkService.list()
    return c.json({ code: 200, data: links })
  })
  .post('/', authGuard, requirePermission('link:manage'),
    zValidator('json', z.object({ name: z.string().min(1), url: z.string().url(), logo: z.string().optional(), sortOrder: z.number().optional() })),
    async (c) => {
      const link = await linkService.create(c.req.valid('json'))
      await cacheGuard.invalidate('links:active')
      return c.json({ code: 201, message: '创建成功', data: link }, 201)
    }
  )
  .put('/:id', authGuard, requirePermission('link:manage'), async (c) => {
    const link = await linkService.update(c.req.param('id'), await c.req.json())
    await cacheGuard.invalidate('links:active')
    return c.json({ code: 200, message: '更新成功', data: link })
  })
  .delete('/:id', authGuard, requirePermission('link:manage'), async (c) => {
    await linkService.delete(c.req.param('id'))
    await cacheGuard.invalidate('links:active')
    return c.json({ code: 200, message: '删除成功' })
  })
