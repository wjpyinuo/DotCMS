/**
 * Search Repository — 搜索数据访问层
 */
import { prisma } from '@dotcms/db'

export class SearchRepository {
  async searchArticles(keyword: string, skip: number, take: number) {
    return prisma.article.findMany({
      where: {
        status: 1,
        OR: [
          { title: { contains: keyword } },
          { summary: { contains: keyword } },
          { content: { contains: keyword } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      skip, take,
      select: { id: true, title: true, slug: true, summary: true, createdAt: true, views: true },
    })
  }

  async countArticles(keyword: string) {
    return prisma.article.count({
      where: {
        status: 1,
        OR: [
          { title: { contains: keyword } },
          { summary: { contains: keyword } },
          { content: { contains: keyword } },
        ],
      },
    })
  }
}

export const searchRepository = new SearchRepository()
