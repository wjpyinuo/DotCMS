/**
 * 评论路由 — HTTP 适配层
 *
 * 端点：
 *   GET    /api/v1/comments/article/:articleId  — 获取文章评论（公开）
 *   POST   /api/v1/comments                     — 发表评论（需登录）
 *   GET    /api/v1/comments                     — 管理评论列表（需 comment:manage 权限）
 *   PUT    /api/v1/comments/:id/review          — 审核评论（需 comment:manage 权限）
 *   DELETE /api/v1/comments/:id                 — 删除评论（需 comment:manage 权限）
 */
import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { ulidSchema } from '@dotcms/shared/schemas'
import { authGuard, optionalAuth, requirePermission } from '../../middleware/auth'
import { getService } from '../../container-setup'
import { MSG } from '../../utils/messages'
const commentService = getService('commentService')

export const commentRoutes = new Hono()
  .get('/article/:articleId', optionalAuth, async (c) => {
    const { articleId } = c.req.param()
    const page = Number(c.req.query('page') ?? 1)
    const result = await commentService.listByArticle(articleId, page)
    return c.json({ code: 200, data: result })
  })
  .post('/', authGuard, zValidator('json', z.object({ articleId: ulidSchema, content: z.string().min(1).max(2000), parentId: ulidSchema.optional() })),
    async (c) => {
      const user = c.get('user')
      const body = c.req.valid('json')
      const comment = await commentService.create(user.id, body)
      return c.json({ code: 201, message: MSG.COMMENTED, data: comment }, 201)
    }
  )
  .get('/', authGuard, requirePermission('comment:manage'), async (c) => {
    const page = Number(c.req.query('page') ?? 1)
    const status = c.req.query('status') ? Number(c.req.query('status')) : undefined
    const result = await commentService.listAll(page, status)
    return c.json({ code: 200, data: result })
  })
  .put('/:id/review', authGuard, requirePermission('comment:manage'), async (c) => {
    const { status } = await c.req.json()
    await commentService.review(c.req.param('id'), status)
    return c.json({ code: 200, message: '审核完成' })
  })
  .delete('/:id', authGuard, requirePermission('comment:manage'), async (c) => {
    await commentService.delete(c.req.param('id'))
    return c.json({ code: 200, message: '删除成功' })
  })
