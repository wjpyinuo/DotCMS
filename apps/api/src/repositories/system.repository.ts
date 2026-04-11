/**
 * System Repository — 系统信息数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class SystemRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async getArticleCount() {
    return this._prisma.article.count()
  }

  async getUserCount() {
    return this._prisma.user.count()
  }

  async getCommentCount() {
    return this._prisma.comment.count()
  }

  async getViewCount() {
    return this._prisma.articleView.count()
  }

  async getDbSize() {
    const result = await this._prisma.$queryRawUnsafe<Array<{ size: string }>>(
      `SELECT ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) AS size
       FROM information_schema.tables WHERE table_schema = DATABASE()`,
    )
    return result[0]?.size ?? '0'
  }

  async ping() {
    await this._prisma.$queryRaw`SELECT 1`
  }

  async cleanOldLogs(beforeDate: Date) {
    const result = await this._prisma.operationLog.deleteMany({ where: { createdAt: { lt: beforeDate } } })
    return result.count
  }

  async cleanExpiredSessions(beforeDate: Date) {
    const result = await this._prisma.customerServiceSession.deleteMany({
      where: { status: 2, closedAt: { lt: beforeDate } },
    })
    return result.count
  }
}

export const systemRepository = new SystemRepository()
