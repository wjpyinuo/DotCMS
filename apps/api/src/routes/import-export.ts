import { prisma } from '@dotcms/db'
import { Hono } from 'hono'
import { authGuard, requirePermission } from '../middleware/auth'
import { logger } from '../utils/logger'

export const importExportRoutes = new Hono()
  .get('/articles/export', authGuard, requirePermission('article:read'), async (c) => {
    const articles = await prisma.article.findMany({
      include: { category: { select: { name: true } }, author: { select: { nickname: true } } },
    })
    c.header('Content-Type', 'application/json')
    c.header('Content-Disposition', 'attachment; filename=articles-export.json')
    return c.json(articles)
  })
  .get('/categories/export', authGuard, requirePermission('category:read'), async (c) => {
    const cats = await prisma.category.findMany()
    c.header('Content-Type', 'application/json')
    c.header('Content-Disposition', 'attachment; filename=categories-export.json')
    return c.json(cats)
  })
  .get('/users/export', authGuard, requirePermission('user:read'), async (c) => {
    const users = await prisma.user.findMany({ select: { id: true, username: true, nickname: true, email: true, phone: true, status: true, createdAt: true } })
    c.header('Content-Type', 'application/json')
    c.header('Content-Disposition', 'attachment; filename=users-export.json')
    return c.json(users)
  })
  .post('/articles/import', authGuard, requirePermission('article:create'), async (c) => {
    const user = c.get('user')
    const body = await c.req.json()
    if (!Array.isArray(body)) return c.json({ code: 400, message: '请提供文章数组' }, 400)

    let count = 0
    let failed = 0
    for (const item of body) {
      try {
        await prisma.article.create({
          data: {
            title: item.title || 'Untitled',
            slug: item.slug || `imported-${Date.now()}-${count}`,
            content: item.content || '',
            excerpt: item.excerpt || '',
            cover: item.cover || '',
            authorId: user.id,
            status: 0,
          },
        })
        count++
      } catch (err) {
        failed++
        logger.warn(`[Import] 文章导入失败: "${item.title}"`, err)
      }
    }
    const msg = failed > 0
      ? `导入完成：成功 ${count} 篇，失败 ${failed} 篇`
      : `成功导入 ${count} 篇文章`
    return c.json({ code: 200, message: msg })
  })
