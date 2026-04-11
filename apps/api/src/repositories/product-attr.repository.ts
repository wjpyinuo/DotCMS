/**
 * Product Attribute Repository — 商品属性数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class ProductAttrRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async findMany(where: Record<string, unknown>) {
    return this._prisma.productAttribute.findMany({ where, orderBy: { sortOrder: 'asc' } })
  }

  async findById(id: string) {
    return this._prisma.productAttribute.findUnique({ where: { id } })
  }

  async create(data: Record<string, unknown>) {
    return this._prisma.productAttribute.create({ data })
  }

  async update(id: string, data: Record<string, unknown>) {
    return this._prisma.productAttribute.update({ where: { id }, data })
  }

  async delete(id: string) {
    return this._prisma.productAttribute.delete({ where: { id } })
  }
}

export const productAttrRepository = new ProductAttrRepository()
