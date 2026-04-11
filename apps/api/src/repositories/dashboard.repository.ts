/**
 * Dashboard Repository — 仪表盘数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class DashboardRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async countArticles(where: Record<string, unknown> = {}) {
    return this._prisma.article.count({ where })
  }

  async countUsers(where: Record<string, unknown> = {}) {
    return this._prisma.user.count({ where })
  }

  async countComments(where: Record<string, unknown> = {}) {
    return this._prisma.comment.count({ where })
  }

  async countViews(articleIds: string[]) {
    if (articleIds.length === 0) return 0
    return this._prisma.articleView.count({ where: { articleId: { in: articleIds } } })
  }

  async getRecentArticles(take: number) {
    return this._prisma.article.findMany({
      orderBy: { createdAt: 'desc' },
      take,
      select: { id: true, title: true, status: true, createdAt: true, views: true },
    })
  }

  async getArticleTrend(days: number) {
    const since = new Date(Date.now() - days * 86400000)
    return this._prisma.article.groupBy({
      by: ['status'],
      where: { createdAt: { gte: since } },
      _count: { id: true },
    })
  }
}

export const dashboardRepository = new DashboardRepository()
