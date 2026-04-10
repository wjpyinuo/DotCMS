/**
 * Category Repository — 分类数据访问层
 */
import { prisma } from '@dotcms/db'

export class CategoryRepository {
  async findMany(where: Record<string, unknown>) {
    return prisma.category.findMany({ where, orderBy: { sortOrder: 'asc' } })
  }

  async findById(id: string) {
    return prisma.category.findUnique({ where: { id } })
  }

  async findBySlug(slug: string) {
    return prisma.category.findUnique({ where: { slug } })
  }

  async create(data: { name: string; slug: string; type: string; sortOrder?: number; parentId?: string }) {
    return prisma.category.create({ data })
  }

  async update(id: string, data: { name?: string; slug?: string; sortOrder?: number; parentId?: string }) {
    return prisma.category.update({ where: { id }, data })
  }

  async delete(id: string) {
    return prisma.category.delete({ where: { id } })
  }

  async count(where: Record<string, unknown>) {
    return prisma.category.count({ where })
  }

  async countArticlesInCategory(categoryId: string) {
    return prisma.article.count({ where: { categoryId } })
  }
}

export const categoryRepository = new CategoryRepository()
