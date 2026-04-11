/**
 * Article Repository — 文章数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'
import { BaseRepository, type PaginatedResult, type PaginationParams } from './base.repository'

/** 文章实体（含关联数据） */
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

export interface ArticleWhereInput {
  deletedAt?: Date | null
  status?: number
  categoryId?: string
  authorId?: string
  OR?: Array<{ title?: { contains: string } } | { excerpt?: { contains: string } }>
}

export interface ArticleCreateInput {
  title: string
  slug: string
  excerpt?: string
  content: string
  cover?: string
  categoryId?: string | null
  authorId: string
  status?: number
  isTop?: boolean
  isRecommend?: boolean
  seoTitle?: string
  seoKeywords?: string
  seoDesc?: string
  publishedAt?: Date | null
}

export interface ArticleUpdateInput {
  title?: string
  slug?: string
  excerpt?: string
  content?: string
  cover?: string
  categoryId?: string | null
  status?: number
  isTop?: boolean
  isRecommend?: boolean
  seoTitle?: string
  seoKeywords?: string
  seoDesc?: string
  publishedAt?: Date | null
  deletedAt?: Date | null
}

const LIST_INCLUDE = {
  category: { select: { id: true, name: true, slug: true } },
  author: { select: { id: true, nickname: true, avatar: true } },
  tags: { select: { id: true, name: true, slug: true, color: true } },
} as const

const DETAIL_INCLUDE = {
  category: true,
  author: { select: { id: true, nickname: true, avatar: true } },
  tags: true,
} as const

export class ArticleRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  /**
   * 分页查询文章列表
   */
  async findManyPaginated(
    params: PaginationParams & {
      where: ArticleWhereInput
      sortBy: string
      sortOrder: 'asc' | 'desc'
    },
  ): Promise<PaginatedResult<ArticleEntity>> {
    const { page, pageSize, where, sortBy, sortOrder } = params
    const skip = (page - 1) * pageSize

    const [items, total] = await Promise.all([
      this._prisma.article.findMany({
        where,
        orderBy: [{ isTop: 'desc' }, { [sortBy]: sortOrder }],
        skip,
        take: pageSize,
        include: LIST_INCLUDE,
      }),
      this._prisma.article.count({ where }),
    ])

    return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) }
  }

  /**
   * 查找单篇文章（含关联数据）
   */
  async findById(id: string) {
    return this._prisma.article.findUnique({
      where: { id },
      include: DETAIL_INCLUDE,
    })
  }

  /**
   * 创建文章
   */
  async create(data: ArticleCreateInput) {
    return this._prisma.article.create({
      data,
      include: LIST_INCLUDE,
    })
  }

  /**
   * 更新文章
   */
  async update(id: string, data: ArticleUpdateInput) {
    return this._prisma.article.update({
      where: { id },
      data,
      include: DETAIL_INCLUDE,
    })
  }

  /**
   * 关联标签
   */
  async connectTags(articleId: string, tagIds: string[]) {
    return this._prisma.article.update({
      where: { id: articleId },
      data: { tags: { connect: tagIds.map((id) => ({ id })) } },
    })
  }

  /**
   * 替换标签
   */
  async setTags(articleId: string, tagIds: string[]) {
    return this._prisma.article.update({
      where: { id: articleId },
      data: { tags: { set: tagIds.map((id) => ({ id })) } },
    })
  }

  /**
   * 批量更新
   */
  async updateMany(ids: string[], data: Partial<ArticleUpdateInput>) {
    return this._prisma.article.updateMany({
      where: { id: { in: ids } },
      data,
    })
  }

  /**
   * 浏览量 +1（直接写库，降级用）
   */
  async incrementViewCount(id: string) {
    return this._prisma.article.update({
      where: { id },
      data: { viewCount: { increment: 1 } },
    })
  }

  async findAllForExport() {
    return this._prisma.article.findMany({
      include: { category: { select: { name: true } }, author: { select: { nickname: true } } },
    })
  }
}

export const articleRepository = new ArticleRepository()
