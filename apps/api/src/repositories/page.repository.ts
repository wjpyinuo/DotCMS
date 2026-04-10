/**
 * Page Repository — 页面数据访问层
 */
import { prisma } from '@dotcms/db'

export class PageRepository {
  async findMany(where: Record<string, unknown>, skip: number, take: number) {
    return prisma.page.findMany({ where, orderBy: { sortOrder: 'asc' }, skip, take })
  }

  async count(where: Record<string, unknown>) {
    return prisma.page.count({ where })
  }

  async findById(id: string) {
    return prisma.page.findUnique({ where: { id } })
  }

  async findBySlug(slug: string) {
    return prisma.page.findUnique({ where: { slug } })
  }

  async create(data: Record<string, unknown>) {
    return prisma.page.create({ data })
  }

  async update(id: string, data: Record<string, unknown>) {
    return prisma.page.update({ where: { id }, data })
  }

  async delete(id: string) {
    return prisma.page.delete({ where: { id } })
  }
}

export const pageRepository = new PageRepository()
