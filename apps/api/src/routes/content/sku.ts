import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../middleware/auth'
import { getService } from '../../container-setup'
const skuService = getService<any>('skuService')

export const skuRoutes = new Hono()
  .get('/article/:articleId', async (c) => {
    const skus = await skuService.list(c.req.param('articleId'))
    return c.json({ code: 200, data: skus })
  })
  .put('/article/:articleId', authGuard, requirePermission('product:manage'),
    zValidator('json', z.array(z.object({ name: z.string(), price: z.number(), stock: z.number(), attrs: z.record(z.string()).default({}), isActive: z.boolean().default(true) }))),
    async (c) => {
      const articleId = c.req.param('articleId')
      const skus = c.req.valid('json')
      const created = await skuService.batchUpdate(articleId, skus)
      return c.json({ code: 200, message: 'SKU 已更新', data: created })
    }
  )
  .put('/:id/stock', authGuard, requirePermission('product:manage'), async (c) => {
    const { stock } = await c.req.json()
    const sku = await skuService.update(c.req.param('id'), { stock })
    return c.json({ code: 200, message: '库存已更新', data: sku })
  })
  .delete('/:id', authGuard, requirePermission('product:manage'), async (c) => {
    await skuService.delete(c.req.param('id'))
    return c.json({ code: 200, message: '删除成功' })
  })
