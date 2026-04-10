import { systemRepository } from '../../repositories/system.repository'
export class SystemService {
  async getInfo() { return systemRepository.getInfo() }
  async getHealth() { return systemRepository.getHealth() }
}
export const systemService = new SystemService()
