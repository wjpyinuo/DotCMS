import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { createCategorySchema, uuidParamSchema } from '@dotcms/shared/schemas'
import { authGuard, requirePermission } from '../middleware/auth'
import { AppError } from '../utils/errors'

export const categoryRoutes = new Hono()
  .get('/', async (c) => {
    const { prisma } = await import('@dotcms/db')
    const type = c.req.query('type')
    const where = type ? { type } : {}

    const categories = await prisma.category.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    })

    // 构建树形结构
    const tree = buildTree(categories)
    return c.json({ code: 200, data: tree })
  })

  .post('/', authGuard, requirePermission('category:create'), zValidator('json', createCategorySchema), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const body = c.req.valid('json')
    const cat = await prisma.category.create({
      data: {
        ...body,
        slug: body.slug ?? body.name.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-'),
      },
    })
    return c.json({ code: 201, message: '创建成功', data: cat }, 201)
  })

  .put('/:id', authGuard, requirePermission('category:update'),
    zValidator('param', uuidParamSchema), async (c) => {
      const { prisma } = await import('@dotcms/db')
      const { id } = c.req.valid('param')
      const body = await c.req.json()
      const cat = await prisma.category.update({ where: { id }, data: body })
      return c.json({ code: 200, message: '更新成功', data: cat })
    }
  )

  .delete('/:id', authGuard, requirePermission('category:delete'),
    zValidator('param', uuidParamSchema), async (c) => {
      const { prisma } = await import('@dotcms/db')
      const { id } = c.req.valid('param')
      const count = await prisma.article.count({ where: { categoryId: id } })
      if (count > 0) throw AppError.conflict('该分类下有文章，无法删除')
      await prisma.category.delete({ where: { id } })
      return c.json({ code: 200, message: '删除成功' })
    }
  )

function buildTree(items: any[], parentId: string | null = null): any[] {
  return items
    .filter(item => item.parentId === parentId)
    .map(item => ({ ...item, children: buildTree(items, item.id) }))
}
