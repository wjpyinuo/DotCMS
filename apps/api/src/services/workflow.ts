/**
 * 工作流审批服务
 *
 * 简单的审核工作流:
 *   草稿 → 待审核 → 已发布 / 已驳回
 *
 * 路由: POST /api/v1/workflow/submit, POST /api/v1/workflow/approve, POST /api/v1/workflow/reject
 */
import { prisma } from '../utils/prisma-client'
import { Hono } from 'hono'
import { z } from 'zod'
import { zValidator } from '@hono/zod-validator'
import { ulidSchema } from '@dotcms/shared/schemas'
import { authGuard, requirePermission } from '../middleware/auth'
import { logger } from '../utils/logger'
import { AppError } from '../utils/errors'
import { fireAndForget } from '../utils/safe-async'
import { indexArticle } from './search'

const submitSchema = z.object({ articleId: ulidSchema })
const reviewSchema = z.object({
  articleId: ulidSchema,
  action: z.enum(['approve', 'reject']),
  comment: z.string().max(500).optional(),
})

// 工作流状态记录在 OperationLog 中
// module: 'workflow', action: 'submit' | 'approve' | 'reject'

export const workflowRoutes = new Hono()
  // 提交审核
  .post('/submit', authGuard, zValidator('json', submitSchema), async (c) => {
    const user = c.get('user')
    const { articleId } = c.req.valid('json')

    const article = await prisma.article.findFirst({ where: { id: articleId } })
    if (!article || article.deletedAt) throw AppError.notFound('文章不存在')
    if (article.authorId !== user.id) throw AppError.forbidden('只能提交自己文章的审核')
    if (article.status !== 0) throw AppError.badRequest('文章当前状态不可提交审核')

    // status: 0=草稿, 1=已发布, 2=待审核, 3=已驳回
    await prisma.article.update({
      where: { id: articleId },
      data: { status: 2 },
    })

    await prisma.operationLog.create({
      data: {
        userId: user.id,
        module: 'workflow',
        action: 'submit',
        detail: `提交审核: "${article.title}"`,
      },
    })

    logger.info(`[Workflow] 提交审核: ${articleId} by ${user.id}`)
    return c.json({ code: 200, message: '已提交审核' })
  })

  // 审核通过
  .post('/approve', authGuard, requirePermission('article:update'), zValidator('json', reviewSchema), async (c) => {
    const user = c.get('user')
    const { articleId, comment } = c.req.valid('json')

    const article = await prisma.article.findFirst({ where: { id: articleId } })
    if (!article || article.deletedAt) throw AppError.notFound('文章不存在')
    if (article.status !== 2) throw AppError.badRequest('文章不在待审核状态')

    await prisma.article.update({
      where: { id: articleId },
      data: { status: 1, publishedAt: new Date() },
    })

    await prisma.operationLog.create({
      data: {
        userId: user.id,
        module: 'workflow',
        action: 'approve',
        detail: `审核通过: "${article.title}"${comment ? ` — ${comment}` : ''}`,
      },
    })

    // 索引到搜索引擎
    fireAndForget(indexArticle({
      id: articleId, title: article.title, slug: article.slug,
      excerpt: article.excerpt, content: article.content,
      cover: article.cover, categoryId: article.categoryId,
      status: 1, isTop: article.isTop, isRecommend: article.isRecommend,
      viewCount: article.viewCount, seoKeywords: article.seoKeywords,
      publishedAt: new Date().toISOString(),
      deletedAt: null, createdAt: article.createdAt.toISOString(),
    }), 'search:index-approve')

    logger.info(`[Workflow] 审核通过: ${articleId} by ${user.id}`)
    return c.json({ code: 200, message: '审核通过，文章已发布' })
  })

  // 审核驳回
  .post('/reject', authGuard, requirePermission('article:update'), zValidator('json', reviewSchema), async (c) => {
    const user = c.get('user')
    const { articleId, comment } = c.req.valid('json')

    const article = await prisma.article.findFirst({ where: { id: articleId } })
    if (!article || article.deletedAt) throw AppError.notFound('文章不存在')
    if (article.status !== 2) throw AppError.badRequest('文章不在待审核状态')

    await prisma.article.update({
      where: { id: articleId },
      data: { status: 3 }, // 已驳回
    })

    await prisma.operationLog.create({
      data: {
        userId: user.id,
        module: 'workflow',
        action: 'reject',
        detail: `审核驳回: "${article.title}"${comment ? ` — ${comment}` : ''}`,
      },
    })

    logger.info(`[Workflow] 审核驳回: ${articleId} by ${user.id}`)
    return c.json({ code: 200, message: '已驳回' })
  })

  // 查询待审核列表
  .get('/pending', authGuard, requirePermission('article:update'), async (c) => {
    const page = parseInt(c.req.query('page') || '1')
    const pageSize = Math.min(parseInt(c.req.query('pageSize') || '20'), 100)

    const [items, total] = await Promise.all([
      prisma.article.findMany({
        where: { status: 2, deletedAt: null },
        select: {
          id: true, title: true, slug: true, excerpt: true, cover: true,
          createdAt: true, updatedAt: true,
          author: { select: { id: true, nickname: true, avatar: true } },
        },
        orderBy: { updatedAt: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.article.count({ where: { status: 2, deletedAt: null } }),
    ])

    return c.json({
      code: 200,
      data: { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) },
    })
  })

  // 审核日志
  .get('/logs', authGuard, requirePermission('article:update'), async (c) => {
    const articleId = c.req.query('articleId')
    const page = parseInt(c.req.query('page') || '1')
    const pageSize = Math.min(parseInt(c.req.query('pageSize') || '20'), 100)

    const where: Record<string, unknown> = { module: 'workflow' }
    if (articleId) where.detail = { contains: articleId }

    const [items, total] = await Promise.all([
      prisma.operationLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.operationLog.count({ where }),
    ])

    return c.json({
      code: 200,
      data: { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) },
    })
  })
