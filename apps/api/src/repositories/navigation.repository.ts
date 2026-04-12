/**
 * Navigation Repository — 导航数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class NavigationRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async findMany(where: Record<string, unknown>, take = 100) {
    return this._prisma.navigation.findMany({ where, orderBy: { sortOrder: 'asc' }, take })
  }

  async findById(id: string) {
    return this._prisma.navigation.findFirst({ where: { id } })
  }

  async create(data: Record<string, unknown>) {
    return this._prisma.navigation.create({ data })
  }

  async update(id: string, data: Record<string, unknown>) {
    return this._prisma.navigation.update({ where: { id }, data })
  }

  async delete(id: string) {
    return this._prisma.navigation.delete({ where: { id } })
  }

  async updateSort(id: string, sortOrder: number) {
    return this._prisma.navigation.update({ where: { id }, data: { sortOrder } })
  }
}

export const navigationRepository = new NavigationRepository()
