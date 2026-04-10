/**
 * Config Repository — 系统配置数据访问层
 */
import { prisma } from '@dotcms/db'

export class ConfigRepository {
  async findAll() {
    return prisma.config.findMany({ orderBy: { key: 'asc' } })
  }

  async findByKey(key: string) {
    return prisma.config.findUnique({ where: { key } })
  }

  async upsert(key: string, value: string) {
    return prisma.config.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    })
  }

  async delete(key: string) {
    return prisma.config.delete({ where: { key } })
  }

  async upsertMany(entries: Array<{ key: string; value: string }>) {
    return Promise.all(entries.map(e => this.upsert(e.key, e.value)))
  }
}

export const configRepository = new ConfigRepository()
