/**
 * Article Service — 文章业务逻辑层
 *
 * 职责：封装文章相关的全部业务逻辑，通过 Repository 访问数据。
 * 路由层只做参数校验 + 调用 service，不直接操作数据库。
 */
import { sanitizeHtml, sanitizeText } from '../../utils/sanitize'
import { AppError } from '../../utils/errors'
import { logger } from '../../utils/logger'
import { fireAndForget } from '../../utils/safe-async'
import { articleRepository, type ArticleCreateInput, type ArticleUpdateInput } from '../../repositories/article.repository'
import { indexArticle, removeArticleFromIndex } from '../search'

// ===== Types =====

/** 文章实体（含关联数据，匹配 Repository 返回类型） */
export interface ArticleEntity {
  id: string
  title: string
  slug: string
  excerpt: string | null
  content: string
  cover: string
  categoryId: string | null
  authorId: string
  status: number
  isTop: boolean
  isRecommend: boolean
  seoTitle: string
  seoKeywords: string
  seoDesc: string
  viewCount: number
  publishedAt: Date | null
  deletedAt: Date | null
  createdAt: Date
  updatedAt: Date
  category?: { id: string; name: string; slug: string } | null
  author?: { id: string; nickname: string; avatar: string } | null
  tags?: Array<{ id: string; name: string; slug: string; color: string }>
}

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

    return articleRepository.findManyPaginated({
      page,
      pageSize,
      where,
      sortBy,
      sortOrder,
    })
  }

  /**
   * 获取文章详情
   */
  async getById(id: string, viewerId?: string) {
    const article = await articleRepository.findById(id)

    if (!article || (article as ArticleEntity).deletedAt) {
      throw AppError.notFound('文章不存在')
    }

    if ((article as ArticleEntity).status !== 1) {
      if (!viewerId || viewerId !== (article as ArticleEntity).authorId) {
        throw AppError.notFound('文章不存在')
      }
    }

    await this.incrementViewCount(id)
    return article
  }

  /**
   * 创建文章
   */
  async create(input: CreateArticleInput, authorId: string) {
    const sanitized = sanitizeArticleInput(input)
    const slug = input.slug ?? slugify(input.title)

    const article = await articleRepository.create({
      ...sanitized,
      title: sanitized.title ?? sanitizeText(input.title),
      slug,
      cover: input.cover ?? '',
      categoryId: input.categoryId ?? null,
      status: input.status ?? 0,
      isTop: input.isTop ?? false,
      isRecommend: input.isRecommend ?? false,
      authorId,
      publishedAt: input.status === 1 ? new Date() : null,
    } as ArticleCreateInput)

    if (input.tagIds?.length) {
      await articleRepository.connectTags((article as ArticleEntity).id, input.tagIds)
    }

    // 索引到搜索引擎
    fireAndForget(indexArticle({
      id: (article as ArticleEntity).id, title: (article as ArticleEntity).title, slug: (article as ArticleEntity).slug,
      excerpt: (article as ArticleEntity).excerpt || '', content: (article as ArticleEntity).content || '',
      cover: (article as ArticleEntity).cover || '', categoryId: (article as ArticleEntity).categoryId,
      status: (article as ArticleEntity).status, isTop: (article as ArticleEntity).isTop,
      isRecommend: (article as ArticleEntity).isRecommend, viewCount: 0,
      seoKeywords: (article as ArticleEntity).seoKeywords || '',
      publishedAt: (article as ArticleEntity).publishedAt ? new Date((article as ArticleEntity).publishedAt).toISOString() : null,
      deletedAt: null, createdAt: new Date((article as ArticleEntity).createdAt).toISOString(),
    }), 'search:index-create')

    logger.info(`[Article] 创建: ${(article as ArticleEntity).id} "${(article as ArticleEntity).title}" by ${authorId}`)
    return article
  }

  /**
   * 更新文章
   */
  async update(id: string, input: UpdateArticleInput) {
    const existing = await articleRepository.findById(id)
    if (!existing) throw AppError.notFound('文章不存在')

    const sanitized = sanitizeArticleInput(input)
    const { tagIds, ...rest } = input

    if (input.status === 1 && (existing as ArticleEntity).status !== 1) {
      sanitized.publishedAt = new Date()
    }

    const article = await articleRepository.update(id, sanitized as ArticleUpdateInput)

    if (tagIds) {
      await articleRepository.setTags(id, tagIds)
    }

    // 索引到搜索引擎
    fireAndForget(indexArticle({
      id, title: (article as ArticleEntity).title, slug: (article as ArticleEntity).slug,
      excerpt: (article as ArticleEntity).excerpt || '', content: (article as ArticleEntity).content || '',
      cover: (article as ArticleEntity).cover || '', categoryId: (article as ArticleEntity).categoryId,
      status: (article as ArticleEntity).status, isTop: (article as ArticleEntity).isTop,
      isRecommend: (article as ArticleEntity).isRecommend, viewCount: (article as ArticleEntity).viewCount || 0,
      seoKeywords: (article as ArticleEntity).seoKeywords || '',
      publishedAt: (article as ArticleEntity).publishedAt ? new Date((article as ArticleEntity).publishedAt).toISOString() : null,
      deletedAt: (article as ArticleEntity).deletedAt ? new Date((article as ArticleEntity).deletedAt).toISOString() : null,
      createdAt: new Date((article as ArticleEntity).createdAt).toISOString(),
    }), 'search:index-update')

    logger.info(`[Article] 更新: ${id}`)
    return article
  }

  /**
   * 软删除文章
   */
  async softDelete(id: string) {
    const existing = await articleRepository.findById(id)
    if (!existing || (existing as ArticleEntity).deletedAt) throw AppError.notFound('文章不存在')

    await articleRepository.update(id, { deletedAt: new Date(), status: 0 })
    fireAndForget(removeArticleFromIndex(id), 'search:remove')
    logger.info(`[Article] 软删除: ${id}`)
  }

  /**
   * 恢复已删除文章
   */
  async restore(id: string) {
    const existing = await articleRepository.findById(id)
    if (!existing || !(existing as ArticleEntity).deletedAt) {
      throw AppError.notFound('文章不存在或未被删除')
    }

    await articleRepository.update(id, { deletedAt: null })
    // 恢复后重新索引
    fireAndForget(indexArticle({
      id, title: (existing as ArticleEntity).title, slug: (existing as ArticleEntity).slug,
      excerpt: (existing as ArticleEntity).excerpt || '', content: (existing as ArticleEntity).content || '',
      cover: (existing as ArticleEntity).cover || '', categoryId: (existing as ArticleEntity).categoryId,
      status: (existing as ArticleEntity).status, isTop: (existing as ArticleEntity).isTop,
      isRecommend: (existing as ArticleEntity).isRecommend, viewCount: (existing as ArticleEntity).viewCount || 0,
      seoKeywords: (existing as ArticleEntity).seoKeywords || '',
      publishedAt: (existing as ArticleEntity).publishedAt ? new Date((existing as ArticleEntity).publishedAt).toISOString() : null,
      deletedAt: null, createdAt: new Date((existing as ArticleEntity).createdAt).toISOString(),
    }), 'search:index-restore')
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
        await articleRepository.updateMany(ids, { status: 1, publishedAt: new Date() })
        break
      case 'draft':
        await articleRepository.updateMany(ids, { status: 0 })
        break
      case 'delete':
        await articleRepository.updateMany(ids, { deletedAt: new Date(), status: 0 })
        break
      case 'setCategory':
        if (!value || !uuidRegex.test(value)) throw AppError.badRequest('分类 ID 不正确')
        await articleRepository.updateMany(ids, { categoryId: value })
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

    fireAndForget(articleRepository.incrementViewCount(id), 'article:view-count')
  }
}

export const articleService = new ArticleService()
