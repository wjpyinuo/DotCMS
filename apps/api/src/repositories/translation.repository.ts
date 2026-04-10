/**
 * Translation Repository — 翻译数据访问层
 */
import { prisma } from '@dotcms/db'

export class TranslationRepository {
  async findTranslations(where: Record<string, unknown>, skip: number, take: number) {
    return prisma.translation.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take })
  }

  async countTranslations(where: Record<string, unknown>) {
    return prisma.translation.count({ where })
  }

  async findTranslationById(id: string) {
    return prisma.translation.findUnique({ where: { id } })
  }

  async createTranslation(data: Record<string, unknown>) {
    return prisma.translation.create({ data })
  }

  async updateTranslation(id: string, data: Record<string, unknown>) {
    return prisma.translation.update({ where: { id }, data })
  }

  async deleteTranslation(id: string) {
    return prisma.translation.delete({ where: { id } })
  }

  async findGlossary(where: Record<string, unknown>) {
    return prisma.glossary.findMany({ where, orderBy: { createdAt: 'desc' } })
  }

  async createGlossary(data: Record<string, unknown>) {
    return prisma.glossary.create({ data })
  }

  async deleteGlossary(id: string) {
    return prisma.glossary.delete({ where: { id } })
  }
}

export const translationRepository = new TranslationRepository()
