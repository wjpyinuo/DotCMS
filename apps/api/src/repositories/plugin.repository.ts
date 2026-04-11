/**
 * Plugin Repository — 插件数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class PluginRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  // Plugin
  async findPluginById(id: string) {
    return this._prisma.plugin.findUnique({ where: { id } }).catch(() => null)
  }

  async togglePlugin(id: string, isActive: boolean) {
    return this._prisma.plugin.update({ where: { id }, data: { isActive } })
  }

  async deletePlugin(id: string) {
    return this._prisma.plugin.delete({ where: { id } })
  }

  // Webhook
  async findWebhooks() {
    return this._prisma.webhook.findMany({ orderBy: { createdAt: 'desc' } })
  }

  async findWebhookById(id: string) {
    return this._prisma.webhook.findUnique({ where: { id } })
  }

  async createWebhook(data: Record<string, unknown>) {
    return this._prisma.webhook.create({ data })
  }

  async updateWebhook(id: string, data: Record<string, unknown>) {
    return this._prisma.webhook.update({ where: { id }, data })
  }

  async deleteWebhook(id: string) {
    return this._prisma.webhook.delete({ where: { id } })
  }
}

export const pluginRepository = new PluginRepository()
