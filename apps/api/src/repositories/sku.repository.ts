/**
 * SKU Repository — 商品 SKU 数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class SkuRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async findMany(where: Record<string, unknown>, skip: number, take: number) {
    return this._prisma.productSku.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take })
  }

  async count(where: Record<string, unknown>) {
    return this._prisma.productSku.count({ where })
  }

  async findById(id: string) {
    return this._prisma.productSku.findUnique({ where: { id } })
  }

  async create(data: Record<string, unknown>) {
    return this._prisma.productSku.create({ data })
  }

  async update(id: string, data: Record<string, unknown>) {
    return this._prisma.productSku.update({ where: { id }, data })
  }

  async delete(id: string) {
    return this._prisma.productSku.delete({ where: { id } })
  }

  async deleteByArticleId(articleId: string) {
    return this._prisma.productSku.deleteMany({ where: { articleId } })
  }
}

export const skuRepository = new SkuRepository()
