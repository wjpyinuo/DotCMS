import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { createCategorySchema, uuidParamSchema } from '@dotcms/shared/schemas'
import { authGuard, requirePermission } from '../middleware/auth'
import { AppError } from '../utils/errors'
import { categoryRepository } from '../repositories/category.repository'

export const categoryRoutes = new Hono()
  .get('/', async (c) => {
    const type = c.req.query('type')
    const where = type ? { type } : {}
    const categories = await categoryRepository.findMany(where)
    const tree = buildTree(categories)
    return c.json({ code: 200, data: tree })
  })

  .post('/', authGuard, requirePermission('category:create'), zValidator('json', createCategorySchema), async (c) => {
    const body = c.req.valid('json')
    const cat = await categoryRepository.create({
      ...body,
      slug: body.slug ?? body.name.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-'),
    })
    return c.json({ code: 201, message: '创建成功', data: cat }, 201)
  })

  .put('/:id', authGuard, requirePermission('category:update'),
    zValidator('param', uuidParamSchema), async (c) => {
      const { id } = c.req.valid('param')
      const body = await c.req.json()
      const cat = await categoryRepository.update(id, body)
      return c.json({ code: 200, message: '更新成功', data: cat })
    }
  )

  .delete('/:id', authGuard, requirePermission('category:delete'),
    zValidator('param', uuidParamSchema), async (c) => {
      const { id } = c.req.valid('param')
      const count = await categoryRepository.countArticlesInCategory(id)
      if (count > 0) throw AppError.conflict('该分类下有文章，无法删除')
      await categoryRepository.delete(id)
      return c.json({ code: 200, message: '删除成功' })
    }
  )

interface CategoryNode {
  id: string
  parentId: string | null
  children: CategoryNode[]
  [key: string]: unknown
}

function buildTree(items: CategoryNode[], parentId: string | null = null): CategoryNode[] {
  return items
    .filter(item => item.parentId === parentId)
    .map(item => ({ ...item, children: buildTree(items, item.id) }))
}
