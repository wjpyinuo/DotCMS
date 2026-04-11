/**
 * Revision Repository — 内容版本数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class RevisionRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async findByArticleId(articleId: string, take: number) {
    return this._prisma.articleRevision.findMany({ where: { articleId }, orderBy: { version: 'desc' }, take })
  }

  async findByVersion(articleId: string, version: number) {
    return this._prisma.articleRevision.findUnique({
      where: { articleId_version: { articleId, version } },
    })
  }

  async restoreArticle(articleId: string, title: string, content: string, excerpt: string) {
    return this._prisma.article.update({
      where: { id: articleId },
      data: { title, content, excerpt },
    })
  }

  async cleanupOld(articleId: string, keep: number) {
    const revisions = await this._prisma.articleRevision.findMany({
      where: { articleId },
      orderBy: { version: 'desc' },
      skip: keep,
      select: { id: true },
    })
    if (revisions.length > 0) {
      await this._prisma.articleRevision.deleteMany({ where: { id: { in: revisions.map((r) => r.id) } } })
    }
    return revisions.length
  }
}

export const revisionRepository = new RevisionRepository()
