import { navigationRepository } from '../../repositories/navigation.repository'
export class NavigationService {
  async list() { return navigationRepository.findMany({}) }
  async create(data: Record<string, unknown>) { return navigationRepository.create(data) }
  async update(id: string, data: Record<string, unknown>) { return navigationRepository.update(id, data) }
  async delete(id: string) { await navigationRepository.delete(id) }
}
export const navigationService = new NavigationService()
