/**
 * SKU Repository — 商品 SKU 数据访问层
 */
import { prisma } from '@dotcms/db'

export class SkuRepository {
  async findMany(where: Record<string, unknown>, skip: number, take: number) {
    return prisma.productSku.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take })
  }

  async count(where: Record<string, unknown>) {
    return prisma.productSku.count({ where })
  }

  async findById(id: string) {
    return prisma.productSku.findUnique({ where: { id } })
  }

  async create(data: Record<string, unknown>) {
    return prisma.productSku.create({ data })
  }

  async update(id: string, data: Record<string, unknown>) {
    return prisma.productSku.update({ where: { id }, data })
  }

  async delete(id: string) {
    return prisma.productSku.delete({ where: { id } })
  }

  async deleteByArticleId(articleId: string) {
    return prisma.productSku.deleteMany({ where: { articleId } })
  }
}

export const skuRepository = new SkuRepository()
