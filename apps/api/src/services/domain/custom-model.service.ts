import { customModelRepository } from '../../repositories/custom-model.repository'
export class CustomModelService {
  async list() { return customModelRepository.findMany() }
  async create(data: Record<string, unknown>) { return customModelRepository.create(data) }
  async update(id: string, data: Record<string, unknown>) { return customModelRepository.update(id, data) }
  async delete(id: string) { await customModelRepository.delete(id) }
}
export const customModelService = new CustomModelService()
