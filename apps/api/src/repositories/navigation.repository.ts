/**
 * Navigation Repository — 导航数据访问层
 */
import { prisma } from '@dotcms/db'

export class NavigationRepository {
  async findMany(where: Record<string, unknown>) {
    return prisma.navigation.findMany({ where, orderBy: { sortOrder: 'asc' } })
  }

  async findById(id: string) {
    return prisma.navigation.findUnique({ where: { id } })
  }

  async create(data: Record<string, unknown>) {
    return prisma.navigation.create({ data })
  }

  async update(id: string, data: Record<string, unknown>) {
    return prisma.navigation.update({ where: { id }, data })
  }

  async delete(id: string) {
    return prisma.navigation.delete({ where: { id } })
  }

  async updateSort(id: string, sortOrder: number) {
    return prisma.navigation.update({ where: { id }, data: { sortOrder } })
  }
}

export const navigationRepository = new NavigationRepository()
