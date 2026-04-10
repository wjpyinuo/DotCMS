/**
 * 翻译路由 — 内容级多语言管理
 *
 * 文章/页面可创建多语言版本，通过 Translation 表关联。
 * API 支持: CRUD 翻译 + 按语言获取内容 + 批量翻译
 */
import { Hono } from 'hono'
import { z } from 'zod'
import { zValidator } from '@hono/zod-validator'
import { prisma } from '@dotcms/db'
import { authGuard } from '../middleware/auth'
import { AppError } from '../utils/errors'
import { logger } from '../utils/logger'

const upsertSchema = z.object({
  contentType: z.enum(['article', 'page']),
  contentId: z.string().uuid(),
  locale: z.string().min(2).max(10),
  title: z.string().max(500).optional(),
  content: z.string().optional(),
  excerpt: z.string().optional(),
})

const querySchema = z.object({
  contentType: z.enum(['article', 'page']),
  contentId: z.string().uuid(),
})

export const translationRoutes = new Hono()
  // 获取内容的所有翻译版本
  .get('/', zValidator('query', querySchema), async (c) => {
    const { contentType, contentId } = c.req.valid('query')

    const translations = await prisma.translation.findMany({
      where: { contentType, contentId },
      orderBy: { locale: 'asc' },
    })

    return c.json({ code: 200, data: translations })
  })

  // 获取指定语言版本
  .get('/:locale', async (c) => {
    const locale = c.req.param('locale')
    const contentType = c.req.query('contentType') || 'article'
    const contentId = c.req.query('contentId')

    if (!contentId) throw AppError.badRequest('缺少 contentId')

    const translation = await prisma.translation.findUnique({
      where: { contentType_contentId_locale: { contentType, contentId, locale } },
    })

    return c.json({ code: 200, data: translation })
  })

  // 创建/更新翻译
  .put('/', authGuard, zValidator('json', upsertSchema), async (c) => {
    const body = c.req.valid('json')

    // 检查原始内容是否存在
    if (body.contentType === 'article') {
      const article = await prisma.article.findUnique({ where: { id: body.contentId } })
      if (!article) throw AppError.notFound('关联文章不存在')
    } else {
      const page = await prisma.page.findUnique({ where: { id: body.contentId } })
      if (!page) throw AppError.notFound('关联页面不存在')
    }

    const translation = await prisma.translation.upsert({
      where: { contentType_contentId_locale: { contentType: body.contentType, contentId: body.contentId, locale: body.locale } },
      create: {
        contentType: body.contentType,
        contentId: body.contentId,
        locale: body.locale,
        title: body.title || '',
        content: body.content || '',
        excerpt: body.excerpt || '',
      },
      update: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.content !== undefined && { content: body.content }),
        ...(body.excerpt !== undefined && { excerpt: body.excerpt }),
      },
    })

    logger.info(`[Translation] ${body.contentType}:${body.contentId} → ${body.locale}`)
    return c.json({ code: 200, message: '翻译已保存', data: translation })
  })

  // 删除翻译
  .delete('/:locale', authGuard, async (c) => {
    const locale = c.req.param('locale')
    const contentType = c.req.query('contentType') || 'article'
    const contentId = c.req.query('contentId')

    if (!contentId) throw AppError.badRequest('缺少 contentId')

    await prisma.translation.delete({
      where: { contentType_contentId_locale: { contentType, contentId, locale } },
    })

    return c.json({ code: 200, message: '翻译已删除' })
  })

  // 获取前台内容（带语言回退）
  .get('/render/:contentType/:contentId/:locale', async (c) => {
    const { contentType, contentId, locale } = c.req.param()

    // 优先返回请求语言版本
    const translation = await prisma.translation.findUnique({
      where: { contentType_contentId_locale: { contentType, contentId, locale } },
    })

    if (translation) {
      return c.json({ code: 200, data: { ...translation, source: 'translation' } })
    }

    // 回退到原始内容
    let original: any = null
    if (contentType === 'article') {
      original = await prisma.article.findUnique({
        where: { id: contentId },
        select: { title: true, content: true, excerpt: true },
      })
    } else {
      original = await prisma.page.findUnique({
        where: { id: contentId },
        select: { title: true, content: true },
      })
    }

    return c.json({
      code: 200,
      data: original ? { ...original, locale, source: 'original' } : null,
    })
  })

  // 获取已翻译语言列表
  .get('/locales/:contentType/:contentId', async (c) => {
    const { contentType, contentId } = c.req.param()

    const translations = await prisma.translation.findMany({
      where: { contentType, contentId },
      select: { locale: true, title: true, updatedAt: true },
    })

    return c.json({ code: 200, data: translations })
  })
