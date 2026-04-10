import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../middleware/auth'
import { getService } from '../../container-setup'
const tagService = getService<any>('tagService')

export const tagRoutes = new Hono()
  .get('/', async (c) => {
    const tags = await tagService.list()
    return c.json({ code: 200, data: tags })
  })
  .post('/', authGuard, requirePermission('tag:create'),
    zValidator('json', z.object({ name: z.string().min(1).max(50), slug: z.string().optional(), color: z.string().optional() })),
    async (c) => {
      const body = c.req.valid('json')
      const tag = await tagService.create(body)
      return c.json({ code: 201, message: '创建成功', data: tag }, 201)
    }
  )
  .delete('/:id', authGuard, requirePermission('tag:delete'), async (c) => {
    await tagService.delete(c.req.param('id'))
    return c.json({ code: 200, message: '删除成功' })
  })
