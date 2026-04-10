/**
 * System Repository — 系统信息数据访问层
 */
import { prisma } from '@dotcms/db'

export class SystemRepository {
  async getArticleCount() {
    return prisma.article.count()
  }

  async getUserCount() {
    return prisma.user.count()
  }

  async getCommentCount() {
    return prisma.comment.count()
  }

  async getViewCount() {
    return prisma.articleView.count()
  }

  async getDbSize() {
    const result = await prisma.$queryRawUnsafe<Array<{ size: string }>>(
      `SELECT ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) AS size
       FROM information_schema.tables WHERE table_schema = DATABASE()`,
    )
    return result[0]?.size ?? '0'
  }

  async ping() {
    await prisma.$queryRaw`SELECT 1`
  }

  async cleanOldLogs(beforeDate: Date) {
    const result = await prisma.operationLog.deleteMany({ where: { createdAt: { lt: beforeDate } } })
    return result.count
  }

  async cleanExpiredSessions(beforeDate: Date) {
    const result = await prisma.customerServiceSession.deleteMany({
      where: { status: 2, closedAt: { lt: beforeDate } },
    })
    return result.count
  }
}

export const systemRepository = new SystemRepository()
