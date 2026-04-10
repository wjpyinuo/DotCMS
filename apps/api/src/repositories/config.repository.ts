/**
 * Config Repository — 系统配置数据访问层
 */
import { prisma } from '@dotcms/db'

export class ConfigRepository {
  async findAll() {
    return prisma.systemConfig.findMany({ orderBy: { group: 'asc' } })
  }

  async findByKey(key: string) {
    return prisma.systemConfig.findUnique({ where: { key } })
  }

  async upsert(key: string, value: string) {
    const group = key.split('.')[0] || 'general'
    return prisma.systemConfig.upsert({
      where: { key },
      update: { value, updatedAt: new Date() },
      create: { key, value, group },
    })
  }

  async delete(key: string) {
    return prisma.systemConfig.delete({ where: { key } })
  }

  async upsertMany(entries: Array<{ key: string; value: string }>) {
    return Promise.all(entries.map(e => this.upsert(e.key, e.value)))
  }
}

export const configRepository = new ConfigRepository()
