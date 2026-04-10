/**
 * Plugin Repository — 插件数据访问层
 */
import { prisma } from '@dotcms/db'

export class PluginRepository {
  // Plugin
  async findPluginById(id: string) {
    return prisma.plugin.findUnique({ where: { id } }).catch(() => null)
  }

  async togglePlugin(id: string, isActive: boolean) {
    return prisma.plugin.update({ where: { id }, data: { isActive } })
  }

  async deletePlugin(id: string) {
    return prisma.plugin.delete({ where: { id } })
  }

  // Webhook
  async findWebhooks() {
    return prisma.webhook.findMany({ orderBy: { createdAt: 'desc' } })
  }

  async findWebhookById(id: string) {
    return prisma.webhook.findUnique({ where: { id } })
  }

  async createWebhook(data: Record<string, unknown>) {
    return prisma.webhook.create({ data })
  }

  async updateWebhook(id: string, data: Record<string, unknown>) {
    return prisma.webhook.update({ where: { id }, data })
  }

  async deleteWebhook(id: string) {
    return prisma.webhook.delete({ where: { id } })
  }
}

export const pluginRepository = new PluginRepository()
