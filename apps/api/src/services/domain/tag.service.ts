/**
 * Tag Service — 标签业务逻辑层
 */
import { sanitizeText } from '../../utils/sanitize'
import { tagRepository } from '../../repositories/tag.repository'

export class TagService {
  async list() {
    return tagRepository.findMany({})
  }

  async create(input: { name: string; slug?: string; color?: string }) {
    const slug = input.slug ?? sanitizeText(input.name).toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    return tagRepository.create({ ...input, slug, name: sanitizeText(input.name) })
  }

  async delete(id: string) {
    await tagRepository.delete(id)
  }
}

export const tagService = new TagService()
