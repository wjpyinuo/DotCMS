import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../middleware/auth'

export const skuRoutes = new Hono()
  .get('/article/:articleId', async (c) => {
    const { prisma } = await import('@dotcms/db')
    const skus = await prisma.productSku.findMany({ where: { articleId: c.req.param('articleId'), isActive: true } })
    return c.json({ code: 200, data: skus })
  })
  .put('/article/:articleId', authGuard, requirePermission('product:manage'),
    zValidator('json', z.array(z.object({ name: z.string(), price: z.number(), stock: z.number(), attrs: z.record(z.string()).default({}), isActive: z.boolean().default(true) }))),
    async (c) => {
      const { prisma } = await import('@dotcms/db')
      const articleId = c.req.param('articleId')
      const skus = c.req.valid('json')
      await prisma.productSku.deleteMany({ where: { articleId } })
      const created = await Promise.all(skus.map(sku => prisma.productSku.create({ data: { ...sku, articleId, attrs: JSON.stringify(sku.attrs) } })))
      return c.json({ code: 200, message: 'SKU 已更新', data: created })
    }
  )
  .put('/:id/stock', authGuard, requirePermission('product:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const { stock } = await c.req.json()
    const sku = await prisma.productSku.update({ where: { id: c.req.param('id') }, data: { stock } })
    return c.json({ code: 200, message: '库存已更新', data: sku })
  })
  .delete('/:id', authGuard, requirePermission('product:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.productSku.delete({ where: { id: c.req.param('id') } })
    return c.json({ code: 200, message: '删除成功' })
  })
