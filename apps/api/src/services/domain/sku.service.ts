/**
 * Sku Service — SKU 业务逻辑层
 */
import { skuRepository } from '../../repositories/sku.repository'

export class SkuService {
  async list(articleId: string) {
    return skuRepository.findMany({ articleId, isActive: true }, 0, 100)
  }

  async batchUpdate(articleId: string, skus: Array<Record<string, unknown>>) {
    await skuRepository.deleteByArticleId(articleId)
    return Promise.all(skus.map(sku =>
      skuRepository.create({ ...sku, articleId, attrs: JSON.stringify(sku.attrs ?? {}) })
    ))
  }

  async update(id: string, data: Record<string, unknown>) {
    return skuRepository.update(id, data)
  }

  async delete(id: string) {
    await skuRepository.delete(id)
  }
}

export const skuService = new SkuService()
