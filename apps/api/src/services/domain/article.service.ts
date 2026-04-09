/**
 * Article Service — 文章业务逻辑层
 *
 * 职责：封装文章相关的全部业务逻辑，与 HTTP 层解耦。
 * 路由层只做参数校验 + 调用 service，不直接操作数据库。
 */
import { prisma } from '@dotcms/db'
import { sanitizeHtml, sanitizeText } from '../../utils/sanitize'
import { AppError } from '../../utils/errors'
import { logger } from '../../utils/logger'

// ===== Types =====

export interface ArticleQueryParams {
  page: number
  pageSize: number
  categoryId?: string
  status?: number
  keyword?: string
  sortBy: 'createdAt' | 'viewCount' | 'publishedAt'
  sortOrder: 'asc' | 'desc'
}

export interface CreateArticleInput {
  title: string
  slug?: string
  excerpt?: string
  content: string
  cover?: string
  categoryId?: string
  status?: number
  isTop?: boolean
  isRecommend?: boolean
  seoTitle?: string
  seoKeywords?: string
  seoDesc?: string
  tagIds?: string[]
}

export interface UpdateArticleInput {
  title?: string
  slug?: string
  excerpt?: string
  content?: string
  cover?: string
  categoryId?: string
  status?: number
  isTop?: boolean
  isRecommend?: boolean
  seoTitle?: string
  seoKeywords?: string
  seoDesc?: string
  tagIds?: string[]
}

export type BatchAction = 'publish' | 'draft' | 'delete' | 'setCategory'

export interface BatchInput {
  ids: string[]
  action: BatchAction
  value?: string
}

export interface PaginatedResult<T> {
  items: T[]
  pagination: {
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
}

const ARTICLE_INCLUDE = {
  category: { select: { id: true, name: true, slug: true } },
  author: { select: { id: true, nickname: true, avatar: true } },
  tags: { select: { id: true, name: true, slug: true, color: true } },
} as const

const ARTICLE_DETAIL_INCLUDE = {
  category: true,
  author: { select: { id: true, nickname: true, avatar: true } },
  tags: true,
} as const

// ===== Helpers =====

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function sanitizeArticleInput(input: CreateArticleInput | UpdateArticleInput) {
  const sanitized: Record<string, unknown> = {}
  if (input.title !== undefined) sanitized.title = sanitizeText(input.title)
  if (input.excerpt !== undefined) sanitized.excerpt = sanitizeText(input.excerpt)
  if (input.content !== undefined) sanitized.content = sanitizeHtml(input.content)
  if (input.seoTitle !== undefined) sanitized.seoTitle = sanitizeText(input.seoTitle)
  if (input.seoKeywords !== undefined) sanitized.seoKeywords = sanitizeText(input.seoKeywords)
  if (input.seoDesc !== undefined) sanitized.seoDesc = sanitizeText(input.seoDesc)
  return sanitized
}

// ===== Service =====

export class ArticleService {
  /**
   * 查询文章列表（公开 — 只返回已发布）
   */
  async list(params: ArticleQueryParams, { publishedOnly = true } = {}) {
    const { page, pageSize, categoryId, status, keyword, sortBy, sortOrder } = params

    const where: Record<string, unknown> = { deletedAt: null }

    if (publishedOnly) {
      where.status = 1
    } else if (status !== undefined) {
      where.status = status
    }

    if (categoryId) where.categoryId = categoryId
    if (keyword) {
      where.OR = [
        { title: { contains: keyword } },
        { excerpt: { contains: keyword } },
      ]
    }

    const [items, total] = await Promise.all([
      prisma.article.findMany({
        where,
        orderBy: [{ isTop: 'desc' }, { [sortBy]: sortOrder }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: ARTICLE_INCLUDE,
      }),
      prisma.article.count({ where }),
    ])

    return {
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    }
  }

  /**
   * 获取文章详情
   * @param viewerId 查看者 ID（可选，用于权限判断未发布文章）
   */
  async getById(id: string, viewerId?: string) {
    const article = await prisma.article.findUnique({
      where: { id },
      include: ARTICLE_DETAIL_INCLUDE,
    })

    if (!article || article.deletedAt) {
      throw AppError.notFound('文章不存在')
    }

    // 未发布文章只有作者本人可见
    if (article.status !== 1) {
      if (!viewerId || viewerId !== article.authorId) {
        throw AppError.notFound('文章不存在')
      }
    }

    // 浏览量：Redis 缓冲 + 异步落库
    await this.incrementViewCount(id)

    return article
  }

  /**
   * 创建文章
   */
  async create(input: CreateArticleInput, authorId: string) {
    const sanitized = sanitizeArticleInput(input)
    const slug = input.slug ?? slugify(input.title)

    const article = await prisma.article.create({
      data: {
        ...sanitized,
        title: sanitized.title ?? sanitizeText(input.title),
        slug,
        cover: input.cover ?? '',
        categoryId: input.categoryId,
        status: input.status ?? 0,
        isTop: input.isTop ?? false,
        isRecommend: input.isRecommend ?? false,
        authorId,
        publishedAt: input.status === 1 ? new Date() : null,
      },
      include: ARTICLE_INCLUDE,
    })

    // 关联标签
    if (input.tagIds?.length) {
      await prisma.article.update({
        where: { id: article.id },
        data: { tags: { connect: input.tagIds.map(id => ({ id })) } },
      })
    }

    logger.info(`[Article] 创建: ${article.id} "${article.title}" by ${authorId}`)
    return article
  }

  /**
   * 更新文章
   */
  async update(id: string, input: UpdateArticleInput) {
    const existing = await prisma.article.findUnique({ where: { id } })
    if (!existing) throw AppError.notFound('文章不存在')

    const sanitized = sanitizeArticleInput(input)
    const { tagIds, ...rest } = input

    // 状态从草稿变为发布时自动设置发布时间
    if (input.status === 1 && existing.status !== 1) {
      sanitized.publishedAt = new Date()
    }

    const article = await prisma.article.update({
      where: { id },
      data: {
        ...sanitized,
        ...(tagIds ? { tags: { set: tagIds.map(tid => ({ id: tid })) } } : {}),
      },
      include: ARTICLE_DETAIL_INCLUDE,
    })

    logger.info(`[Article] 更新: ${id}`)
    return article
  }

  /**
   * 软删除文章
   */
  async softDelete(id: string) {
    const existing = await prisma.article.findUnique({ where: { id } })
    if (!existing || existing.deletedAt) throw AppError.notFound('文章不存在')

    await prisma.article.update({
      where: { id },
      data: { deletedAt: new Date(), status: 0 },
    })

    logger.info(`[Article] 软删除: ${id}`)
  }

  /**
   * 恢复已删除文章
   */
  async restore(id: string) {
    const existing = await prisma.article.findUnique({ where: { id } })
    if (!existing || !existing.deletedAt) {
      throw AppError.notFound('文章不存在或未被删除')
    }

    await prisma.article.update({
      where: { id },
      data: { deletedAt: null },
    })

    logger.info(`[Article] 恢复: ${id}`)
  }

  /**
   * 批量操作
   */
  async batch(input: BatchInput) {
    const { ids, action, value } = input

    if (!ids.length) throw AppError.badRequest('请选择文章')

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    if (!ids.every(id => typeof id === 'string' && uuidRegex.test(id))) {
      throw AppError.badRequest('ID 格式不正确')
    }

    switch (action) {
      case 'publish':
        await prisma.article.updateMany({
          where: { id: { in: ids } },
          data: { status: 1, publishedAt: new Date() },
        })
        break
      case 'draft':
        await prisma.article.updateMany({
          where: { id: { in: ids } },
          data: { status: 0 },
        })
        break
      case 'delete':
        await prisma.article.updateMany({
          where: { id: { in: ids } },
          data: { deletedAt: new Date(), status: 0 },
        })
        break
      case 'setCategory':
        if (!value || !uuidRegex.test(value)) throw AppError.badRequest('分类 ID 不正确')
        await prisma.article.updateMany({
          where: { id: { in: ids } },
          data: { categoryId: value },
        })
        break
      default:
        throw AppError.badRequest('不支持的批量操作')
    }

    logger.info(`[Article] 批量操作: ${action} × ${ids.length}`)
    return ids.length
  }

  /**
   * 浏览量递增（Redis 缓冲 + 异步落库）
   */
  private async incrementViewCount(id: string) {
    try {
      const { getRedisClient } = await import('../cache')
      const redis = getRedisClient()
      if (redis) {
        await redis.incr(`views:buffer:article:${id}`)
        const ttl = await redis.ttl(`views:buffer:article:${id}`)
        if (ttl === -1) await redis.expire(`views:buffer:article:${id}`, 86400)
        return
      }
    } catch {
      // Redis 不可用时降级
    }

    // 内存降级：直接写库（fire-and-forget）
    prisma.article.update({
      where: { id },
      data: { viewCount: { increment: 1 } },
    }).catch(() => {})
  }
}

// 单例导出
export const articleService = new ArticleService()
