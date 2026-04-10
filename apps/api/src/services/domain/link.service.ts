import { linkRepository } from '../../repositories/link.repository'
export class LinkService {
  async list(status?: number) { return linkRepository.findMany(status !== undefined ? { status } : {}, 0, 100) }
  async create(data: Record<string, unknown>) { return linkRepository.create(data) }
  async update(id: string, data: Record<string, unknown>) { return linkRepository.update(id, data) }
  async delete(id: string) { await linkRepository.delete(id) }
}
export const linkService = new LinkService()
