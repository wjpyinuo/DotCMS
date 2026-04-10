import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { createCategorySchema, uuidParamSchema } from '@dotcms/shared/schemas'
import { authGuard, requirePermission } from '../middleware/auth'
import { getService } from '../../container-setup'
const categoryService = getService<any>('categoryService')

export const categoryRoutes = new Hono()
  .get('/', async (c) => {
    const type = c.req.query('type')
    const tree = await categoryService.list(type)
    return c.json({ code: 200, data: tree })
  })

  .post('/', authGuard, requirePermission('category:create'), zValidator('json', createCategorySchema), async (c) => {
    const body = c.req.valid('json')
    const cat = await categoryService.create(body)
    return c.json({ code: 201, message: '创建成功', data: cat }, 201)
  })

  .put('/:id', authGuard, requirePermission('category:update'),
    zValidator('param', uuidParamSchema), async (c) => {
      const { id } = c.req.valid('param')
      const body = await c.req.json()
      const cat = await categoryService.update(id, body)
      return c.json({ code: 200, message: '更新成功', data: cat })
    }
  )

  .delete('/:id', authGuard, requirePermission('category:delete'),
    zValidator('param', uuidParamSchema), async (c) => {
      const { id } = c.req.valid('param')
      await categoryService.delete(id)
      return c.json({ code: 200, message: '删除成功' })
    }
  )
