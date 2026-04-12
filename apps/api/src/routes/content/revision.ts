import { Hono } from 'hono'
import { authGuard, requirePermission } from '../../middleware/auth'
import { AppError } from '../../utils/errors'
import { revisionRepository } from '../../repositories/revision.repository'

export const revisionRoutes = new Hono()
  .get('/article/:articleId', authGuard, async (c) => {
    const revisions = await revisionRepository.findByArticleId(c.req.param('articleId'), 50)
    return c.json({ code: 200, data: revisions })
  })
  .get('/article/:articleId/version/:version', authGuard, async (c) => {
    const rev = await revisionRepository.findByVersion(c.req.param('articleId'), Number(c.req.param('version')))
    if (!rev) throw AppError.notFound('版本不存在')
    return c.json({ code: 200, data: rev })
  })
  .post('/article/:articleId/restore/:version', authGuard, requirePermission('article:update'), async (c) => {
    const articleId = c.req.param('articleId')
    const version = Number(c.req.param('version'))
    const rev = await revisionRepository.findByVersion(articleId, version)
    if (!rev) throw AppError.notFound('版本不存在')
    const article = await revisionRepository.restoreArticle(articleId, rev.title, rev.content, rev.excerpt)
    return c.json({ code: 200, message: `已回滚到版本 ${version}`, data: article })
  })
  .get('/article/:articleId/diff', authGuard, async (c) => {
    const articleId = c.req.param('articleId')
    const v1 = Number(c.req.query('from') ?? 1)
    const v2 = Number(c.req.query('to') ?? 2)
    const [rev1, rev2] = await Promise.all([
      revisionRepository.findByVersion(articleId, v1),
      revisionRepository.findByVersion(articleId, v2),
    ])
    return c.json({ code: 200, data: { from: rev1, to: rev2 } })
  })
  .delete('/article/:articleId/cleanup', authGuard, requirePermission('article:delete'), async (c) => {
    const keep = Number(c.req.query('keep') ?? 10)
    const cleaned = await revisionRepository.cleanupOld(c.req.param('articleId'), keep)
    return c.json({ code: 200, message: `已清理 ${cleaned} 个旧版本` })
  })
