import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { createPageSchema, uuidParamSchema, paginationSchema } from '@dotcms/shared/schemas'
import { authGuard, optionalAuth, requirePermission } from '../middleware/auth'
import { getService } from '../../container-setup'
const pageService = getService<any>('pageService')

export const pageRoutes = new Hono()
  .get('/', optionalAuth, zValidator('query', paginationSchema), async (c) => {
    const { page, pageSize } = c.req.valid('query')
    const result = await pageService.list(page, pageSize)
    return c.json({ code: 200, data: result })
  })

  .get('/:id', optionalAuth, zValidator('param', uuidParamSchema), async (c) => {
    const pageData = await pageService.getById(c.req.valid('param').id)
    return c.json({ code: 200, data: pageData })
  })

  .post('/', authGuard, requirePermission('page:create'), zValidator('json', createPageSchema), async (c) => {
    const body = c.req.valid('json')
    const pageData = await pageService.create(body)
    return c.json({ code: 201, message: '创建成功', data: pageData }, 201)
  })

  .put('/:id', authGuard, requirePermission('page:update'),
    zValidator('param', uuidParamSchema), async (c) => {
      const body = await c.req.json()
      const pageData = await pageService.update(c.req.valid('param').id, body)
      return c.json({ code: 200, message: '更新成功', data: pageData })
    }
  )

  .delete('/:id', authGuard, requirePermission('page:delete'),
    zValidator('param', uuidParamSchema), async (c) => {
      await pageService.delete(c.req.valid('param').id)
      return c.json({ code: 200, message: '删除成功' })
    }
  )
