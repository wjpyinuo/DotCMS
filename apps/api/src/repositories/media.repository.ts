/**
 * Media Repository — 媒体数据访问层
 */
import { prisma } from '@dotcms/db'

export class MediaRepository {
  async findMany(where: Record<string, unknown>, skip: number, take: number) {
    return prisma.media.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take })
  }

  async count(where: Record<string, unknown>) {
    return prisma.media.count({ where })
  }

  async findById(id: string) {
    return prisma.media.findUnique({ where: { id } })
  }

  async create(data: { filename: string; originalName: string; mimeType: string; size: number; url: string; userId: string }) {
    return prisma.media.create({ data })
  }

  async delete(id: string) {
    return prisma.media.delete({ where: { id } })
  }
}

export const mediaRepository = new MediaRepository()
