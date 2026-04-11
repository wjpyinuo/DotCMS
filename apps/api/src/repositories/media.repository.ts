/**
 * Media Repository — 媒体数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class MediaRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async findMany(where: Record<string, unknown>, skip: number, take: number) {
    return this._prisma.media.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take })
  }

  async count(where: Record<string, unknown>) {
    return this._prisma.media.count({ where })
  }

  async findById(id: string) {
    return this._prisma.media.findUnique({ where: { id } })
  }

  async create(data: {
    filename: string
    originalName: string
    mimeType: string
    size: number
    url: string
    userId: string
  }) {
    return this._prisma.media.create({ data })
  }

  async delete(id: string) {
    return this._prisma.media.delete({ where: { id } })
  }
}

export const mediaRepository = new MediaRepository()
