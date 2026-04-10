/**
 * Media Service — 媒体管理业务逻辑层
 */
import { mediaRepository } from '../../repositories/media.repository'

export class MediaService {
  async list(page: number, type?: string, pageSize = 20) {
    const where: Record<string, unknown> = {}
    if (type) where.mimeType = { startsWith: type }
    const [items, total] = await Promise.all([
      mediaRepository.findMany(where, (page - 1) * pageSize, pageSize),
      mediaRepository.count(where),
    ])
    return { items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } }
  }

  async create(data: Record<string, unknown>) {
    return mediaRepository.create(data)
  }

  async delete(id: string) {
    await mediaRepository.delete(id)
  }
}

export const mediaService = new MediaService()
