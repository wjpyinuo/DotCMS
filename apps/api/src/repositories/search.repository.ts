/**
 * Search Repository — 搜索数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class SearchRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async searchArticles(keyword: string, where: Record<string, unknown>, skip: number, take: number) {
    return this._prisma.article.findMany({
      where: {
        ...where,
        OR: [{ title: { contains: keyword } }, { excerpt: { contains: keyword } }, { content: { contains: keyword } }],
      },
      select: {
        id: true,
        title: true,
        slug: true,
        excerpt: true,
        cover: true,
        categoryId: true,
        isTop: true,
        isRecommend: true,
        viewCount: true,
        publishedAt: true,
      },
      orderBy: { publishedAt: 'desc' },
      skip,
      take,
    })
  }

  async countArticles(keyword: string, where: Record<string, unknown>) {
    return this._prisma.article.count({
      where: {
        ...where,
        OR: [{ title: { contains: keyword } }, { excerpt: { contains: keyword } }, { content: { contains: keyword } }],
      },
    })
  }
}

export const searchRepository = new SearchRepository()
