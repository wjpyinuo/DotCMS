/**
 * Category Repository — 分类数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class CategoryRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async findMany(where: Record<string, unknown>) {
    return this._prisma.category.findMany({ where, orderBy: { sortOrder: 'asc' } })
  }

  async findById(id: string) {
    return this._prisma.category.findUnique({ where: { id } })
  }

  async findBySlug(slug: string) {
    return this._prisma.category.findUnique({ where: { slug } })
  }

  async create(data: { name: string; slug: string; type: string; sortOrder?: number; parentId?: string }) {
    return this._prisma.category.create({ data })
  }

  async update(id: string, data: { name?: string; slug?: string; sortOrder?: number; parentId?: string }) {
    return this._prisma.category.update({ where: { id }, data })
  }

  async delete(id: string) {
    return this._prisma.category.delete({ where: { id } })
  }

  async count(where: Record<string, unknown>) {
    return this._prisma.category.count({ where })
  }

  async countArticlesInCategory(categoryId: string) {
    return this._prisma.article.count({ where: { categoryId } })
  }
}

export const categoryRepository = new CategoryRepository()
