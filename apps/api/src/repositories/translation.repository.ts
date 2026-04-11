/**
 * Translation Repository — 翻译数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class TranslationRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async findByContent(contentType: string, contentId: string) {
    return this._prisma.translation.findMany({
      where: { contentType, contentId },
      orderBy: { locale: 'asc' },
    })
  }

  async findByLocale(contentType: string, contentId: string, locale: string) {
    return this._prisma.translation.findUnique({
      where: { contentType_contentId_locale: { contentType, contentId, locale } },
    })
  }

  async upsertTranslation(data: {
    contentType: string
    contentId: string
    locale: string
    title?: string
    content?: string
    excerpt?: string
  }) {
    return this._prisma.translation.upsert({
      where: {
        contentType_contentId_locale: { contentType: data.contentType, contentId: data.contentId, locale: data.locale },
      },
      create: {
        contentType: data.contentType,
        contentId: data.contentId,
        locale: data.locale,
        title: data.title || '',
        content: data.content || '',
        excerpt: data.excerpt || '',
      },
      update: {
        ...(data.title !== undefined && { title: data.title }),
        ...(data.content !== undefined && { content: data.content }),
        ...(data.excerpt !== undefined && { excerpt: data.excerpt }),
      },
    })
  }

  async deleteTranslation(contentType: string, contentId: string, locale: string) {
    return this._prisma.translation.delete({
      where: { contentType_contentId_locale: { contentType, contentId, locale } },
    })
  }

  async findLocales(contentType: string, contentId: string) {
    return this._prisma.translation.findMany({
      where: { contentType, contentId },
      select: { locale: true, title: true, updatedAt: true },
    })
  }

  // ---- 关联内容校验 ----

  async findArticle(id: string, select?: Record<string, boolean>) {
    return this._prisma.article.findUnique({ where: { id }, select })
  }

  async findPage(id: string, select?: Record<string, boolean>) {
    return this._prisma.page.findUnique({ where: { id }, select })
  }

  // ---- 词汇表 ----

  async findGlossary(where: Record<string, unknown>) {
    return this._prisma.glossary.findMany({ where, orderBy: { createdAt: 'desc' } })
  }

  async createGlossary(data: Record<string, unknown>) {
    return this._prisma.glossary.create({ data })
  }

  async deleteGlossary(id: string) {
    return this._prisma.glossary.delete({ where: { id } })
  }
}

export const translationRepository = new TranslationRepository()
