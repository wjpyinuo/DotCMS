import { Hono } from 'hono'
import { authGuard, requirePermission } from '../middleware/auth'
import { AppError } from '../utils/errors'

export const revisionRoutes = new Hono()
  // 获取文章版本列表
  .get('/article/:articleId', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const revisions = await prisma.articleRevision.findMany({
      where: { articleId: c.req.param('articleId') },
      orderBy: { version: 'desc' },
      take: 50,
    })
    return c.json({ code: 200, data: revisions })
  })
  // 获取单个版本
  .get('/article/:articleId/version/:version', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const rev = await prisma.articleRevision.findUnique({
      where: { articleId_version: { articleId: c.req.param('articleId'), version: Number(c.req.param('version')) } },
    })
    if (!rev) throw AppError.notFound('版本不存在')
    return c.json({ code: 200, data: rev })
  })
  // 回滚到指定版本
  .post('/article/:articleId/restore/:version', authGuard, requirePermission('article:update'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const articleId = c.req.param('articleId')
    const version = Number(c.req.param('version'))
    const rev = await prisma.articleRevision.findUnique({ where: { articleId_version: { articleId, version } } })
    if (!rev) throw AppError.notFound('版本不存在')

    const article = await prisma.article.update({
      where: { id: articleId },
      data: { title: rev.title, content: rev.content, excerpt: rev.excerpt },
    })
    return c.json({ code: 200, message: `已回滚到版本 ${version}`, data: article })
  })
  // 版本对比
  .get('/article/:articleId/diff', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const articleId = c.req.param('articleId')
    const v1 = Number(c.req.query('from') ?? 1)
    const v2 = Number(c.req.query('to') ?? 2)

    const [rev1, rev2] = await Promise.all([
      prisma.articleRevision.findUnique({ where: { articleId_version: { articleId, version: v1 } } }),
      prisma.articleRevision.findUnique({ where: { articleId_version: { articleId, version: v2 } } }),
    ])
    return c.json({ code: 200, data: { from: rev1, to: rev2 } })
  })
  // 清理旧版本
  .delete('/article/:articleId/cleanup', authGuard, requirePermission('article:delete'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const keep = Number(c.req.query('keep') ?? 10)
    const articleId = c.req.param('articleId')
    const revisions = await prisma.articleRevision.findMany({
      where: { articleId }, orderBy: { version: 'desc' }, skip: keep, select: { id: true },
    })
    if (revisions.length > 0) {
      await prisma.articleRevision.deleteMany({ where: { id: { in: revisions.map(r => r.id) } } })
    }
    return c.json({ code: 200, message: `已清理 ${revisions.length} 个旧版本` })
  })
