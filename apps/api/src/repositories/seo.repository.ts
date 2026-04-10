/**
 * SEO Repository — SEO 数据访问层
 */
import { prisma } from '@dotcms/db'

export class SeoRepository {
  async findRedirects(where: Record<string, unknown>, skip: number, take: number) {
    return prisma.redirect.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take })
  }

  async countRedirects(where: Record<string, unknown>) {
    return prisma.redirect.count({ where })
  }

  async findRedirectById(id: string) {
    return prisma.redirect.findUnique({ where: { id } })
  }

  async findRedirectByPath(fromPath: string) {
    return prisma.redirect.findUnique({ where: { fromPath } })
  }

  async createRedirect(data: { fromPath: string; toPath: string; statusCode: number }) {
    return prisma.redirect.create({ data })
  }

  async updateRedirect(id: string, data: Record<string, unknown>) {
    return prisma.redirect.update({ where: { id }, data })
  }

  async deleteRedirect(id: string) {
    return prisma.redirect.delete({ where: { id } })
  }
}

export const seoRepository = new SeoRepository()
