import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../../middleware/auth'
import { getService } from '../../container-setup'
import { cacheGuard } from '../../services/cache-guard'
const navigationService = getService('navigationService')

export const navigationRoutes = new Hono()
  .get('/', async (c) => {
    const navs = await cacheGuard.remember('navigation:all', 600, () => navigationService.list())
    return c.json({ code: 200, data: navs })
  })
  .post('/', authGuard, requirePermission('navigation:manage'),
    zValidator('json', z.object({ name: z.string().min(1), location: z.enum(['header', 'footer']), items: z.array(z.any()).default([]) })),
    async (c) => {
      const body = c.req.valid('json')
      const nav = await navigationService.create({ ...body, items: JSON.stringify(body.items) })
      await cacheGuard.invalidate('navigation:all')
      return c.json({ code: 201, message: '创建成功', data: nav }, 201)
    }
  )
  .put('/:id', authGuard, requirePermission('navigation:manage'), async (c) => {
    const body = await c.req.json()
    const nav = await navigationService.update(c.req.param('id'), { ...body, items: body.items ? JSON.stringify(body.items) : undefined })
    return c.json({ code: 200, message: '更新成功', data: nav })
  })
  .delete('/:id', authGuard, requirePermission('navigation:manage'), async (c) => {
    await navigationService.delete(c.req.param('id'))
    return c.json({ code: 200, message: '删除成功' })
  })
