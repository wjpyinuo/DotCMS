/**
 * Dashboard Repository — 仪表盘数据访问层
 */
import { prisma } from '@dotcms/db'

export class DashboardRepository {
  async countArticles(where: Record<string, unknown> = {}) {
    return prisma.article.count({ where })
  }

  async countUsers(where: Record<string, unknown> = {}) {
    return prisma.user.count({ where })
  }

  async countComments(where: Record<string, unknown> = {}) {
    return prisma.comment.count({ where })
  }

  async countViews(articleIds: string[]) {
    if (articleIds.length === 0) return 0
    return prisma.articleView.count({ where: { articleId: { in: articleIds } } })
  }

  async getRecentArticles(take: number) {
    return prisma.article.findMany({
      orderBy: { createdAt: 'desc' }, take,
      select: { id: true, title: true, status: true, createdAt: true, views: true },
    })
  }

  async getArticleTrend(days: number) {
    const since = new Date(Date.now() - days * 86400000)
    return prisma.article.groupBy({
      by: ['status'],
      where: { createdAt: { gte: since } },
      _count: { id: true },
    })
  }
}

export const dashboardRepository = new DashboardRepository()
