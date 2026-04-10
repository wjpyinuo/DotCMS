/**
 * Product Attribute Repository — 商品属性数据访问层
 */
import { prisma } from '@dotcms/db'

export class ProductAttrRepository {
  async findMany(where: Record<string, unknown>) {
    return prisma.productAttribute.findMany({ where, orderBy: { sortOrder: 'asc' } })
  }

  async findById(id: string) {
    return prisma.productAttribute.findUnique({ where: { id } })
  }

  async create(data: Record<string, unknown>) {
    return prisma.productAttribute.create({ data })
  }

  async update(id: string, data: Record<string, unknown>) {
    return prisma.productAttribute.update({ where: { id }, data })
  }

  async delete(id: string) {
    return prisma.productAttribute.delete({ where: { id } })
  }
}

export const productAttrRepository = new ProductAttrRepository()
