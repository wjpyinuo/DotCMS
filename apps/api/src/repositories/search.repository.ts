/**
 * Search Repository — 搜索数据访问层
 */
import { prisma } from '@dotcms/db'

export class SearchRepository {
  async searchArticles(keyword: string, where: Record<string, unknown>, skip: number, take: number) {
    return prisma.article.findMany({
      where: {
        ...where,
        OR: [
          { title: { contains: keyword } },
          { excerpt: { contains: keyword } },
          { content: { contains: keyword } },
        ],
      },
      select: {
        id: true, title: true, slug: true, excerpt: true, cover: true,
        categoryId: true, isTop: true, isRecommend: true, viewCount: true,
        publishedAt: true,
      },
      orderBy: { publishedAt: 'desc' },
      skip, take,
    })
  }

  async countArticles(keyword: string, where: Record<string, unknown>) {
    return prisma.article.count({
      where: {
        ...where,
        OR: [
          { title: { contains: keyword } },
          { excerpt: { contains: keyword } },
          { content: { contains: keyword } },
        ],
      },
    })
  }
}

export const searchRepository = new SearchRepository()
