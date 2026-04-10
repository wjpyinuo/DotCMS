/**
 * Inquiry Service — 询盘业务逻辑层
 */
import { sanitizeText } from '../../utils/sanitize'
import { inquiryRepository } from '../../repositories/inquiry.repository'

export class InquiryService {
  async create(userId: string | undefined, input: Record<string, unknown>) {
    return inquiryRepository.create({ ...input, userId })
  }

  async list(page: number, status?: number) {
    const pageSize = 20
    const where: Record<string, unknown> = {}
    if (status !== undefined) where.status = status
    const [items, total] = await Promise.all([
      inquiryRepository.findMany(where, (page - 1) * pageSize, pageSize),
      inquiryRepository.count(where),
    ])
    return { items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } }
  }

  async listByUser(userId: string) {
    return inquiryRepository.findMany({ userId }, 0, 100)
  }

  async reply(id: string, reply: string) {
    return inquiryRepository.update(id, { reply: sanitizeText(reply), repliedAt: new Date(), status: 1 })
  }

  async delete(id: string) {
    await inquiryRepository.delete(id)
  }
}

export const inquiryService = new InquiryService()
