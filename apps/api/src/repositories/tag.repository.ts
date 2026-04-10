/**
 * Tag Repository — 标签数据访问层
 */
import { prisma } from '@dotcms/db'

export class TagRepository {
  async findMany(where: Record<string, unknown>) {
    return prisma.tag.findMany({ where, orderBy: { name: 'asc' } })
  }

  async findById(id: string) {
    return prisma.tag.findUnique({ where: { id } })
  }

  async findByName(name: string) {
    return prisma.tag.findUnique({ where: { name } })
  }

  async create(data: { name: string; slug?: string; color?: string }) {
    return prisma.tag.create({ data })
  }

  async delete(id: string) {
    return prisma.tag.delete({ where: { id } })
  }

  async getArticleTags(articleId: string) {
    return prisma.articleTag.findMany({
      where: { articleId },
      include: { tag: true },
    })
  }

  async setArticleTags(articleId: string, tagIds: string[]) {
    await prisma.articleTag.deleteMany({ where: { articleId } })
    if (tagIds.length > 0) {
      await prisma.articleTag.createMany({
        data: tagIds.map(tagId => ({ articleId, tagId })),
      })
    }
  }
}

export const tagRepository = new TagRepository()
