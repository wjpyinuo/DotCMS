import { prisma } from '@dotcms/db'
import { Hono } from 'hono'
import { authGuard, requirePermission } from '../middleware/auth'
import { logger } from '../utils/logger'

export const translationRoutes = new Hono()
  // 文章翻译列表
  .get('/article/:articleId', authGuard, async (c) => {
    const translations = await prisma.translation.findMany({
      where: { contentType: 'article', contentId: c.req.param('articleId') },
    })
    return c.json({ code: 200, data: translations })
  })
  // 获取单个翻译
  .get('/article/:articleId/:locale', async (c) => {
    const t = await prisma.translation.findUnique({
      where: { contentType_contentId_locale: {
        contentType: 'article', contentId: c.req.param('articleId'), locale: c.req.param('locale'),
      } },
    })
    return c.json({ code: 200, data: t })
  })
  // 创建/更新翻译
  .put('/article/:articleId/:locale', authGuard, requirePermission('article:update'), async (c) => {
    const body = await c.req.json()
    const t = await prisma.translation.upsert({
      where: { contentType_contentId_locale: {
        contentType: 'article', contentId: c.req.param('articleId'), locale: c.req.param('locale'),
      } },
      update: { title: body.title, content: body.content, excerpt: body.excerpt ?? '', updatedAt: new Date() },
      create: { contentType: 'article', contentId: c.req.param('articleId'), locale: c.req.param('locale'), title: body.title, content: body.content, excerpt: body.excerpt ?? '' },
    })
    return c.json({ code: 200, message: '翻译已保存', data: t })
  })
  // 删除翻译
  .delete('/article/:articleId/:locale', authGuard, requirePermission('article:delete'), async (c) => {
    try {
      await prisma.translation.delete({
        where: { contentType_contentId_locale: {
          contentType: 'article', contentId: c.req.param('articleId'), locale: c.req.param('locale'),
        } },
      })
    } catch (err: any) {
      // P2025 = Record to delete does not exist
      if (err?.code !== 'P2025') {
        logger.error('[Translation] 删除失败:', err)
        throw err
      }
    }
    return c.json({ code: 200, message: '已删除' })
  })
  // 支持的语言
  .get('/locales', async (c) => {
    const locales = (process.env.SUPPORTED_LOCALES || 'zh-CN,en,ja,ko').split(',')
    return c.json({ code: 200, data: locales, default: process.env.DEFAULT_LOCALE || 'zh-CN' })
  })
