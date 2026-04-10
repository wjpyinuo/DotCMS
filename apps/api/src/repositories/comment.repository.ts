/**
 * Comment Repository — 评论数据访问层
 */
import { prisma } from '@dotcms/db'

export class CommentRepository {
  async findMany(where: Record<string, unknown>, skip: number, take: number) {
    return prisma.comment.findMany({
      where, orderBy: { createdAt: 'desc' }, skip, take,
      include: { user: { select: { id: true, nickname: true, avatar: true } } },
    })
  }

  async count(where: Record<string, unknown>) {
    return prisma.comment.count({ where })
  }

  async findById(id: string) {
    return prisma.comment.findUnique({ where: { id } })
  }

  async create(data: { content: string; articleId: string; userId: string; parentId?: string }) {
    return prisma.comment.create({ data })
  }

  async update(id: string, data: { content?: string; status?: number }) {
    return prisma.comment.update({ where: { id }, data })
  }

  async delete(id: string) {
    return prisma.comment.delete({ where: { id } })
  }

  async deleteByArticleId(articleId: string) {
    return prisma.comment.deleteMany({ where: { articleId } })
  }
}

export const commentRepository = new CommentRepository()
