/**
 * Revision Repository — 内容版本数据访问层
 */
import { prisma } from '@dotcms/db'

export class RevisionRepository {
  async findMany(where: Record<string, unknown>, skip: number, take: number) {
    return prisma.revision.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take })
  }

  async count(where: Record<string, unknown>) {
    return prisma.revision.count({ where })
  }

  async findById(id: string) {
    return prisma.revision.findUnique({ where: { id } })
  }

  async findLatest(articleId: string) {
    return prisma.revision.findFirst({
      where: { articleId },
      orderBy: { version: 'desc' },
    })
  }

  async create(data: { articleId: string; content: string; version: number; userId: string }) {
    return prisma.revision.create({ data })
  }

  async rollback(articleId: string, versionId: string) {
    const revision = await prisma.revision.findUnique({ where: { id: versionId } })
    if (!revision || revision.articleId !== articleId) return null
    return prisma.article.update({
      where: { id: articleId },
      data: { content: revision.content },
    })
  }
}

export const revisionRepository = new RevisionRepository()
