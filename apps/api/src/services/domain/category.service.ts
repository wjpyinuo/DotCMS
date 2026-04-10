/**
 * Category Service — 分类业务逻辑层
 */
import { AppError } from '../../utils/errors'
import { sanitizeText } from '../../utils/sanitize'
import { categoryRepository } from '../../repositories/category.repository'

interface CategoryNode {
  id: string
  parentId: string | null
  children: CategoryNode[]
  [key: string]: unknown
}

function buildTree(items: CategoryNode[], parentId: string | null = null): CategoryNode[] {
  return items
    .filter(item => item.parentId === parentId)
    .map(item => ({ ...item, children: buildTree(items, item.id) }))
}

export class CategoryService {
  async list(type?: string) {
    const where = type ? { type } : {}
    const categories = await categoryRepository.findMany(where)
    return buildTree(categories as CategoryNode[])
  }

  async create(input: { name: string; slug?: string; [key: string]: unknown }) {
    const slug = input.slug ?? sanitizeText(input.name).toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    return categoryRepository.create({ ...input, slug, name: sanitizeText(input.name) })
  }

  async update(id: string, data: Record<string, unknown>) {
    return categoryRepository.update(id, data)
  }

  async delete(id: string) {
    const count = await categoryRepository.countArticlesInCategory(id)
    if (count > 0) throw AppError.conflict('该分类下有文章，无法删除')
    await categoryRepository.delete(id)
  }
}

export const categoryService = new CategoryService()
