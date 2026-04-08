/**
 * 文章路由 — CRUD + 搜索 + 批量操作
 */
import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { createArticleSchema, updateArticleSchema, articleQuerySchema, uuidParamSchema } from '@dotcms/shared/schemas'
import { authGuard, optionalAuth, requirePermission } from '../middleware/auth'
import { AppError } from '../utils/errors'
import type { ApiResponse, PaginatedResponse, Article } from '@dotcms/shared'

export const articleRoutes = new Hono()
  // ========== 公开读取 ==========
  .get('/', optionalAuth, zValidator('query', articleQuerySchema), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const { page, pageSize, categoryId, status, keyword, sortBy, sortOrder } = c.req.valid('query')

    const where: any = {}
    // 公开接口只返回已发布文章
    if (status !== undefined) where.status = status
    else where.status = 1
    if (categoryId) where.categoryId = categoryId
    if (keyword) where.OR = [
      { title: { contains: keyword } },
      { excerpt: { contains: keyword } },
    ]

    const [items, total] = await Promise.all([
      prisma.article.findMany({
        where,
        orderBy: [{ isTop: 'desc' }, { [sortBy]: sortOrder }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          author: { select: { id: true, nickname: true, avatar: true } },
          tags: { select: { id: true, name: true, slug: true, color: true } },
        },
      }),
      prisma.article.count({ where }),
    ])

    return c.json<ApiResponse<PaginatedResponse<any>>>({
      code: 200,
      data: {
        items,
        pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
      },
    })
  })

  // ========== 文章详情 ==========
  .get('/:id', optionalAuth, zValidator('param', uuidParamSchema), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const { id } = c.req.valid('param')

    const article = await prisma.article.findUnique({
      where: { id },
      include: {
        category: true,
        author: { select: { id: true, nickname: true, avatar: true } },
        tags: true,
      },
    })
    if (!article) throw AppError.notFound('文章不存在')

    // 非已发布文章需要作者或管理员权限
    if (article.status !== 1) {
      const user = c.get('user')
      if (!user || (user.id !== article.authorId)) throw AppError.notFound('文章不存在')
    }

    // 异步自增浏览量
    prisma.article.update({ where: { id }, data: { viewCount: { increment: 1 } } }).catch(() => {})

    return c.json<ApiResponse<any>>({ code: 200, data: article })
  })

  // ========== 创建文章 ==========
  .post('/', authGuard, requirePermission('article:create'), zValidator('json', createArticleSchema), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    const body = c.req.valid('json')

    const article = await prisma.article.create({
      data: {
        title: body.title,
        slug: body.slug ?? body.title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-'),
        excerpt: body.excerpt ?? '',
        content: body.content,
        cover: body.cover ?? '',
        categoryId: body.categoryId,
        status: body.status ?? 0,
        isTop: body.isTop ?? false,
        isRecommend: body.isRecommend ?? false,
        seoTitle: body.seoTitle ?? '',
        seoKeywords: body.seoKeywords ?? '',
        seoDesc: body.seoDesc ?? '',
        authorId: user.id,
        publishedAt: body.status === 1 ? new Date() : null,
      },
      include: { category: true, author: { select: { id: true, nickname: true } } },
    })

    // 关联标签
    if (body.tagIds?.length) {
      await prisma.article.update({
        where: { id: article.id },
        data: { tags: { connect: body.tagIds.map(id => ({ id })) } },
      })
    }

    return c.json<ApiResponse<any>>({ code: 201, message: '创建成功', data: article }, 201)
  })

  // ========== 更新文章 ==========
  .put('/:id', authGuard, requirePermission('article:update'),
    zValidator('param', uuidParamSchema),
    zValidator('json', updateArticleSchema),
    async (c) => {
      const { prisma } = await import('@dotcms/db')
      const { id } = c.req.valid('param')
      const body = c.req.valid('json')

      const existing = await prisma.article.findUnique({ where: { id } })
      if (!existing) throw AppError.notFound('文章不存在')

      const { tagIds, ...data } = body as any
      if (body.status === 1 && existing.status !== 1) {
        (data as any).publishedAt = new Date()
      }

      const article = await prisma.article.update({
        where: { id },
        data: {
          ...data,
          ...(tagIds ? { tags: { set: tagIds.map((tid: string) => ({ id: tid })) } } : {}),
        },
        include: { category: true, author: { select: { id: true, nickname: true } }, tags: true },
      })

      return c.json<ApiResponse<any>>({ code: 200, message: '更新成功', data: article })
    }
  )

  // ========== 删除文章 ==========
  .delete('/:id', authGuard, requirePermission('article:delete'),
    zValidator('param', uuidParamSchema),
    async (c) => {
      const { prisma } = await import('@dotcms/db')
      const { id } = c.req.valid('param')

      const existing = await prisma.article.findUnique({ where: { id } })
      if (!existing) throw AppError.notFound('文章不存在')

      await prisma.article.delete({ where: { id } })
      return c.json({ code: 200, message: '删除成功' })
    }
  )

  // ========== 批量操作 ==========
  .post('/batch', authGuard, requirePermission('article:update'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const { ids, action, value } = await c.req.json()

    if (!Array.isArray(ids) || ids.length === 0) throw AppError.badRequest('请选择文章')

    switch (action) {
      case 'publish':
        await prisma.article.updateMany({ where: { id: { in: ids } }, data: { status: 1, publishedAt: new Date() } })
        break
      case 'draft':
        await prisma.article.updateMany({ where: { id: { in: ids } }, data: { status: 0 } })
        break
      case 'delete':
        await prisma.article.deleteMany({ where: { id: { in: ids } } })
        break
      case 'setCategory':
        await prisma.article.updateMany({ where: { id: { in: ids } }, data: { categoryId: value } })
        break
      default:
        throw AppError.badRequest('不支持的批量操作')
    }

    return c.json({ code: 200, message: `批量${action}成功，影响 ${ids.length} 条` })
  })
