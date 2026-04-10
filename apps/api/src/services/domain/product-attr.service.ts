import { productAttrRepository } from '../../repositories/product-attr.repository'
export class ProductAttrService {
  async list() { return productAttrRepository.findMany() }
  async create(data: Record<string, unknown>) { return productAttrRepository.create(data) }
  async update(id: string, data: Record<string, unknown>) { return productAttrRepository.update(id, data) }
  async delete(id: string) { await productAttrRepository.delete(id) }
}
export const productAttrService = new ProductAttrService()
