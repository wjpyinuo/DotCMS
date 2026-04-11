/**
 * SEO Repository — SEO 数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class SeoRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async findRedirects(where: Record<string, unknown>, skip: number, take: number) {
    return this._prisma.redirect.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take })
  }

  async countRedirects(where: Record<string, unknown>) {
    return this._prisma.redirect.count({ where })
  }

  async findRedirectById(id: string) {
    return this._prisma.redirect.findUnique({ where: { id } })
  }

  async findRedirectByPath(fromPath: string) {
    return this._prisma.redirect.findUnique({ where: { fromPath } })
  }

  async createRedirect(data: { fromPath: string; toPath: string; statusCode: number }) {
    return this._prisma.redirect.create({ data })
  }

  async updateRedirect(id: string, data: Record<string, unknown>) {
    return this._prisma.redirect.update({ where: { id }, data })
  }

  async deleteRedirect(id: string) {
    return this._prisma.redirect.delete({ where: { id } })
  }
}

export const seoRepository = new SeoRepository()
