/**
 * Comment Repository — 评论数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class CommentRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async findMany(where: Record<string, unknown>, skip: number, take: number) {
    return this._prisma.comment.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: { user: { select: { id: true, nickname: true, avatar: true } } },
    })
  }

  async count(where: Record<string, unknown>) {
    return this._prisma.comment.count({ where })
  }

  async findById(id: string) {
    return this._prisma.comment.findUnique({ where: { id } })
  }

  async create(data: { content: string; articleId: string; userId: string; parentId?: string }) {
    return this._prisma.comment.create({ data })
  }

  async update(id: string, data: { content?: string; status?: number }) {
    return this._prisma.comment.update({ where: { id }, data })
  }

  async delete(id: string) {
    return this._prisma.comment.delete({ where: { id } })
  }

  async deleteByArticleId(articleId: string) {
    return this._prisma.comment.deleteMany({ where: { articleId } })
  }
}

export const commentRepository = new CommentRepository()
