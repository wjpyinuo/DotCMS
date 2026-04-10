/**
 * Link Repository — 友链数据访问层
 */
import { prisma } from '@dotcms/db'

export class LinkRepository {
  async findMany(where: Record<string, unknown>, skip: number, take: number) {
    return prisma.link.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take })
  }

  async count(where: Record<string, unknown>) {
    return prisma.link.count({ where })
  }

  async findById(id: string) {
    return prisma.link.findUnique({ where: { id } })
  }

  async create(data: Record<string, unknown>) {
    return prisma.link.create({ data })
  }

  async update(id: string, data: Record<string, unknown>) {
    return prisma.link.update({ where: { id }, data })
  }

  async delete(id: string) {
    return prisma.link.delete({ where: { id } })
  }
}

export const linkRepository = new LinkRepository()
