/**
 * Page Service — 页面业务逻辑层
 */
import { AppError } from '../../utils/errors'
import { sanitizeHtml, sanitizeText } from '../../utils/sanitize'
import { pageRepository } from '../../repositories/page.repository'

export interface CreatePageInput {
  title: string
  slug?: string
  content: string
  cover?: string
  status?: number
  isHome?: boolean
}

export interface UpdatePageInput {
  title?: string
  content?: string
  seoTitle?: string
  seoKeywords?: string
  seoDesc?: string
  status?: number
  isHome?: boolean
  cover?: string
}

export class PageService {
  async list(page: number, pageSize: number) {
    const where = { status: 1 }
    const [items, total] = await Promise.all([
      pageRepository.findMany(where, (page - 1) * pageSize, pageSize),
      pageRepository.count(where),
    ])
    return {
      items,
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    }
  }

  async getById(id: string) {
    const page = await pageRepository.findById(id)
    if (!page) throw AppError.notFound('页面不存在')
    return page
  }

  async create(input: CreatePageInput) {
    const slug = input.slug ?? sanitizeText(input.title).toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    return pageRepository.create({
      title: sanitizeText(input.title),
      slug,
      content: sanitizeHtml(input.content),
      cover: input.cover ?? '',
      status: input.status ?? 0,
      isHome: input.isHome ?? false,
    })
  }

  async update(id: string, input: UpdatePageInput) {
    const sanitized: Record<string, unknown> = {}
    if (input.title !== undefined) sanitized.title = sanitizeText(input.title)
    if (input.content !== undefined) sanitized.content = sanitizeHtml(input.content)
    if (input.seoTitle !== undefined) sanitized.seoTitle = sanitizeText(input.seoTitle)
    if (input.seoKeywords !== undefined) sanitized.seoKeywords = sanitizeText(input.seoKeywords)
    if (input.seoDesc !== undefined) sanitized.seoDesc = sanitizeText(input.seoDesc)
    if (input.status !== undefined) sanitized.status = input.status
    if (input.isHome !== undefined) sanitized.isHome = input.isHome
    if (input.cover !== undefined) sanitized.cover = input.cover
    return pageRepository.update(id, sanitized)
  }

  async delete(id: string) {
    await pageRepository.delete(id)
  }
}

export const pageService = new PageService()
