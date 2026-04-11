/**
 * Page Repository — 页面数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class PageRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async findMany(where: Record<string, unknown>, skip: number, take: number) {
    return this._prisma.page.findMany({ where, orderBy: { sortOrder: 'asc' }, skip, take })
  }

  async count(where: Record<string, unknown>) {
    return this._prisma.page.count({ where })
  }

  async findById(id: string) {
    return this._prisma.page.findUnique({ where: { id } })
  }

  async findBySlug(slug: string) {
    return this._prisma.page.findUnique({ where: { slug } })
  }

  async create(data: Record<string, unknown>) {
    return this._prisma.page.create({ data })
  }

  async update(id: string, data: Record<string, unknown>) {
    return this._prisma.page.update({ where: { id }, data })
  }

  async delete(id: string) {
    return this._prisma.page.delete({ where: { id } })
  }
}

export const pageRepository = new PageRepository()
