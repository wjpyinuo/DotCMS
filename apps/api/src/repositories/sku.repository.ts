/**
 * SKU Repository — 商品 SKU 数据访问层
 */
import { prisma } from '@dotcms/db'

export class SkuRepository {
  async findMany(where: Record<string, unknown>, skip: number, take: number) {
    return prisma.sku.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take })
  }

  async count(where: Record<string, unknown>) {
    return prisma.sku.count({ where })
  }

  async findById(id: string) {
    return prisma.sku.findUnique({ where: { id } })
  }

  async create(data: Record<string, unknown>) {
    return prisma.sku.create({ data })
  }

  async update(id: string, data: Record<string, unknown>) {
    return prisma.sku.update({ where: { id }, data })
  }

  async delete(id: string) {
    return prisma.sku.delete({ where: { id } })
  }
}

export const skuRepository = new SkuRepository()
