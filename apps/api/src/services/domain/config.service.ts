/**
 * Config Service — 系统配置业务逻辑层
 */
import { configRepository } from '../../repositories/config.repository'

export class ConfigService {
  async getAll() {
    return configRepository.findAll()
  }

  async upsert(entries: Record<string, string>) {
    await configRepository.upsertMany(
      Object.entries(entries).map(([key, value]) => ({ key, value: String(value) }))
    )
  }
}

export const configService = new ConfigService()
