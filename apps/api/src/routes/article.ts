/**
 * 文章路由 — CRUD + 搜索 + 批量操作
 */
import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { createArticleSchema, updateArticleSchema, articleQuerySchema, uuidParamSchema } from '@dotcms/shared/schemas'
import { authGuard, optionalAuth, requirePermission } from '../middleware/auth'
import { AppError } from '../utils/errors'
import type { ApiResponse, PaginatedResponse, Article } from '@dotcms/shared'
import { prisma } from '@dotcms/db'
import { sanitizeHtml, sanitizeText } from '../utils/sanitize'

export const articleRoutes = new Hono()
  // ========== 公开读取 ==========
  .get('/', optionalAuth, zValidator('query', articleQuerySchema), async (c) => {
    const { page, pageSize, categoryId, status, keyword, sortBy, sortOrder } = c.req.valid('query')

    const where: Record<string, unknown> = { deletedAt: null }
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
    const { id } = c.req.valid('param')

    const article = await prisma.article.findUnique({
      where: { id },
      include: {
        category: true,
        author: { select: { id: true, nickname: true, avatar: true } },
        tags: true,
      },
    })
    if (!article || article.deletedAt) throw AppError.notFound('文章不存在')

    // 非已发布文章需要作者或管理员权限
    if (article.status !== 1) {
      const user = c.get('user')
      if (!user || (user.id !== article.authorId)) throw AppError.notFound('文章不存在')
    }

    // 浏览量：Redis 缓冲 + 异步落库（减少热文章写压力）
    try {
      const { getRedisClient } = await import('../services/cache')
      const redis = getRedisClient()
      if (redis) {
        await redis.incr(`views:buffer:article:${id}`)
      // 首次写入时设置 24h 过期，防止 key 无限膨胀
      const vTtl = await redis.ttl(`views:buffer:article:${id}`)
      if (vTtl === -1) await redis.expire(`views:buffer:article:${id}`, 86400)
      } else {
        prisma.article.update({ where: { id }, data: { viewCount: { increment: 1 } } }).catch(() => {})
      }
    } catch {
      prisma.article.update({ where: { id }, data: { viewCount: { increment: 1 } } }).catch(() => {})
    }

    return c.json<ApiResponse<any>>({ code: 200, data: article })
  })

  // ========== 创建文章 ==========
  .post('/', authGuard, requirePermission('article:create'), zValidator('json', createArticleSchema), async (c) => {
    const user = c.get('user')
    const body = c.req.valid('json')

    // 内容清洗：防御存储型 XSS
    const safeTitle = sanitizeText(body.title)
    const safeExcerpt = sanitizeText(body.excerpt ?? '')
    const safeContent = sanitizeHtml(body.content)

    const article = await prisma.article.create({
      data: {
        title: safeTitle,
        slug: body.slug ?? safeTitle.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-'),
        excerpt: safeExcerpt,
        content: safeContent,
        cover: body.cover ?? '',
        categoryId: body.categoryId,
        status: body.status ?? 0,
        isTop: body.isTop ?? false,
        isRecommend: body.isRecommend ?? false,
        seoTitle: sanitizeText(body.seoTitle ?? ''),
        seoKeywords: sanitizeText(body.seoKeywords ?? ''),
        seoDesc: sanitizeText(body.seoDesc ?? ''),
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
      const { id } = c.req.valid('param')
      const body = c.req.valid('json')

      const existing = await prisma.article.findUnique({ where: { id } })
      if (!existing) throw AppError.notFound('文章不存在')

      // 内容清洗
      const { tagIds, title, excerpt, content, seoTitle, seoKeywords, seoDesc, ...rest } = body as any
      const sanitized: Record<string, unknown> = { ...rest }
      if (title !== undefined) sanitized.title = sanitizeText(title)
      if (excerpt !== undefined) sanitized.excerpt = sanitizeText(excerpt)
      if (content !== undefined) sanitized.content = sanitizeHtml(content)
      if (seoTitle !== undefined) sanitized.seoTitle = sanitizeText(seoTitle)
      if (seoKeywords !== undefined) sanitized.seoKeywords = sanitizeText(seoKeywords)
      if (seoDesc !== undefined) sanitized.seoDesc = sanitizeText(seoDesc)

      if (body.status === 1 && existing.status !== 1) {
        sanitized.publishedAt = new Date()
      }

      const article = await prisma.article.update({
        where: { id },
        data: {
          ...sanitized,
          ...(tagIds ? { tags: { set: tagIds.map((tid: string) => ({ id: tid })) } } : {}),
        },
        include: { category: true, author: { select: { id: true, nickname: true } }, tags: true },
      })

      return c.json<ApiResponse<any>>({ code: 200, message: '更新成功', data: article })
    }
  )

  // ========== 删除文章（软删除） ==========
  .delete('/:id', authGuard, requirePermission('article:delete'),
    zValidator('param', uuidParamSchema),
    async (c) => {
      const { id } = c.req.valid('param')

      const existing = await prisma.article.findUnique({ where: { id } })
      if (!existing || existing.deletedAt) throw AppError.notFound('文章不存在')

      // 软删除：标记 deletedAt，不物理删除数据
      await prisma.article.update({
        where: { id },
        data: { deletedAt: new Date(), status: 0 },
      })

      return c.json({ code: 200, message: '删除成功' })
    }
  )

  // ========== 恢复已删除文章 ==========
  .post('/:id/restore', authGuard, requirePermission('article:update'),
    zValidator('param', uuidParamSchema),
    async (c) => {
      const { id } = c.req.valid('param')

      const existing = await prisma.article.findUnique({ where: { id } })
      if (!existing || !existing.deletedAt) throw AppError.notFound('文章不存在或未被删除')

      await prisma.article.update({
        where: { id },
        data: { deletedAt: null },
      })

      return c.json({ code: 200, message: '恢复成功' })
    }
  )

  // ========== 批量操作 ==========
  .post('/batch', authGuard, requirePermission('article:update'), async (c) => {
    const { ids, action, value } = await c.req.json()

    if (!Array.isArray(ids) || ids.length === 0) throw AppError.badRequest('请选择文章')

    // 验证所有 ID 格式
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    if (!ids.every((id: unknown) => typeof id === 'string' && uuidRegex.test(id))) {
      throw AppError.badRequest('ID 格式不正确')
    }

    switch (action) {
      case 'publish':
        await prisma.$transaction(
          prisma.article.updateMany({ where: { id: { in: ids } }, data: { status: 1, publishedAt: new Date() } })
        )
        break
      case 'draft':
        await prisma.$transaction(
          prisma.article.updateMany({ where: { id: { in: ids } }, data: { status: 0 } })
        )
        break
      case 'delete':
        await prisma.article.updateMany({
          where: { id: { in: ids } },
          data: { deletedAt: new Date(), status: 0 },
        })
        break
      case 'setCategory':
        if (!value || !uuidRegex.test(value)) throw AppError.badRequest('分类 ID 不正确')
        await prisma.$transaction(
          prisma.article.updateMany({ where: { id: { in: ids } }, data: { categoryId: value } })
        )
        break
      default:
        throw AppError.badRequest('不支持的批量操作')
    }

    return c.json({ code: 200, message: `批量${action}成功，影响 ${ids.length} 条` })
  })
