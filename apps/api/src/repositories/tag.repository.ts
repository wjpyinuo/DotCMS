/**
 * Tag Repository — 标签数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class TagRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async findMany(where: Record<string, unknown>, take = 500) {
    return this._prisma.tag.findMany({ where, orderBy: { name: 'asc' }, take })
  }

  async findById(id: string) {
    return this._prisma.tag.findFirst({ where: { id } })
  }

  async findByName(name: string) {
    return this._prisma.tag.findFirst({ where: { name } })
  }

  async create(data: { name: string; slug?: string; color?: string }) {
    return this._prisma.tag.create({ data })
  }

  async delete(id: string) {
    return this._prisma.tag.delete({ where: { id } })
  }

  async getArticleTags(articleId: string) {
    return this._prisma.articleTag.findMany({
      where: { articleId },
      include: { tag: true },
    })
  }

  async setArticleTags(articleId: string, tagIds: string[]) {
    await this._prisma.articleTag.deleteMany({ where: { articleId } })
    if (tagIds.length > 0) {
      await this._prisma.articleTag.createMany({
        data: tagIds.map((tagId) => ({ articleId, tagId })),
      })
    }
  }
}

export const tagRepository = new TagRepository()
