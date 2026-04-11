/**
 * Inquiry Repository — 询价数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class InquiryRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async findMany(where: Record<string, unknown>, skip: number, take: number) {
    return this._prisma.inquiry.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: {
        user: { select: { id: true, nickname: true, avatar: true } },
      },
    })
  }

  async count(where: Record<string, unknown>) {
    return this._prisma.inquiry.count({ where })
  }

  async findById(id: string) {
    return this._prisma.inquiry.findUnique({ where: { id } })
  }

  async create(data: Record<string, unknown>) {
    return this._prisma.inquiry.create({ data })
  }

  async update(id: string, data: Record<string, unknown>) {
    return this._prisma.inquiry.update({ where: { id }, data })
  }

  async delete(id: string) {
    return this._prisma.inquiry.delete({ where: { id } })
  }
}

export const inquiryRepository = new InquiryRepository()
