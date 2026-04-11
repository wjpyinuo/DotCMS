/**
 * Link Repository — 友链数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class LinkRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async findMany(where: Record<string, unknown>, skip: number, take: number) {
    return this._prisma.link.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take })
  }

  async count(where: Record<string, unknown>) {
    return this._prisma.link.count({ where })
  }

  async findById(id: string) {
    return this._prisma.link.findUnique({ where: { id } })
  }

  async create(data: Record<string, unknown>) {
    return this._prisma.link.create({ data })
  }

  async update(id: string, data: Record<string, unknown>) {
    return this._prisma.link.update({ where: { id }, data })
  }

  async delete(id: string) {
    return this._prisma.link.delete({ where: { id } })
  }
}

export const linkRepository = new LinkRepository()
