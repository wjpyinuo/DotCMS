/**
 * Comment Service — 评论业务逻辑层
 */
import { sanitizeText } from '../../utils/sanitize'
import { commentRepository } from '../../repositories/comment.repository'

export class CommentService {
  async listByArticle(articleId: string, page: number, pageSize = 20) {
    const where = { articleId, status: 1 }
    const [items, total] = await Promise.all([
      commentRepository.findMany(where, (page - 1) * pageSize, pageSize),
      commentRepository.count(where),
    ])
    return { items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } }
  }

  async listAll(page: number, status?: number) {
    const pageSize = 20
    const where: Record<string, unknown> = {}
    if (status !== undefined) where.status = status
    const [items, total] = await Promise.all([
      commentRepository.findMany(where, (page - 1) * pageSize, pageSize),
      commentRepository.count(where),
    ])
    return { items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } }
  }

  async create(userId: string, input: { articleId: string; content: string; parentId?: string }) {
    return commentRepository.create({ ...input, content: sanitizeText(input.content), userId })
  }

  async review(id: string, status: number) {
    await commentRepository.update(id, { status })
  }

  async delete(id: string) {
    await commentRepository.delete(id)
  }
}

export const commentService = new CommentService()
