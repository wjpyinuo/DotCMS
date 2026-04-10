/**
 * Customer Service Repository — 客服数据访问层
 */
import { prisma } from '@dotcms/db'

export class CustomerServiceRepository {
  async findMany(where: Record<string, unknown>, skip: number, take: number) {
    return prisma.customerService.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take })
  }

  async count(where: Record<string, unknown>) {
    return prisma.customerService.count({ where })
  }

  async findById(id: string) {
    return prisma.customerService.findUnique({ where: { id } })
  }

  async create(data: Record<string, unknown>) {
    return prisma.customerService.create({ data })
  }

  async update(id: string, data: Record<string, unknown>) {
    return prisma.customerService.update({ where: { id }, data })
  }

  async delete(id: string) {
    return prisma.customerService.delete({ where: { id } })
  }
}

export const customerServiceRepository = new CustomerServiceRepository()
