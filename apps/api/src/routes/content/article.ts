/**
 * 文章路由 — HTTP 适配层
 *
 * 只做参数校验 + 调用 ArticleService，不直接操作数据库。
 */
import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { createArticleSchema, updateArticleSchema, articleQuerySchema, uuidParamSchema } from '@dotcms/shared/schemas'
import { authGuard, optionalAuth, requirePermission } from '../../middleware/auth'
import { getService } from '../../container-setup'
import { cacheGuard } from '../../services/cache-guard'
const articleService = getService('articleService')
import type { ApiResponse, PaginatedResponse, Article } from '@dotcms/shared'
import { z } from 'zod'

// 批量操作 schema
const batchSchema = z.object({
  ids: z.array(z.string().uuid()).min(1),
  action: z.enum(['publish', 'draft', 'delete', 'setCategory']),
  value: z.string().uuid().optional(),
})

export const articleRoutes = new Hono()
  // ========== 公开读取 ==========
  .get('/', optionalAuth, zValidator('query', articleQuerySchema), async (c) => {
    const params = c.req.valid('query')
    const result = await articleService.list(params, { publishedOnly: true })

    return c.json<ApiResponse<PaginatedResponse<Article>>>({
      code: 200,
      data: result,
    })
  })

  // ========== 文章详情（带缓存穿透防护） ==========
  .get('/:id', optionalAuth, zValidator('param', uuidParamSchema), async (c) => {
    const { id } = c.req.valid('param')
    const user = c.get('user')

    // 公开访问时启用缓存穿透防护：空值缓存 + 互斥锁
    if (!user) {
      const cached = await cacheGuard.remember(
        `article:public:${id}`,
        300,
        async () => {
          try {
            return await articleService.getById(id)
          } catch {
            return null
          }
        },
        { nullTtl: 30 },
      )
      return c.json<ApiResponse<Article>>({ code: 200, data: cached as unknown as Article })
    }

    // 已登录用户：穿透防护 + 正常逻辑
    const article = await articleService.getById(id, user.id)
    return c.json<ApiResponse<Article>>({ code: 200, data: article as unknown as Article })
  })

  // ========== 创建文章 ==========
  .post('/', authGuard, requirePermission('article:create'), zValidator('json', createArticleSchema), async (c) => {
    const user = c.get('user')
    const body = c.req.valid('json')
    const article = await articleService.create(body, user.id)

    return c.json<ApiResponse<Article>>({ code: 201, message: '创建成功', data: article as unknown as Article }, 201)
  })

  // ========== 更新文章 ==========
  .put('/:id', authGuard, requirePermission('article:update'),
    zValidator('param', uuidParamSchema),
    zValidator('json', updateArticleSchema),
    async (c) => {
      const { id } = c.req.valid('param')
      const body = c.req.valid('json')
      const article = await articleService.update(id, body)
      // 写操作后清除缓存
      await cacheGuard.invalidate(`article:public:${id}`, 'articles:list:*')

      return c.json<ApiResponse<Article>>({ code: 200, message: '更新成功', data: article as unknown as Article })
    }
  )

  // ========== 删除文章（软删除） ==========
  .delete('/:id', authGuard, requirePermission('article:delete'),
    zValidator('param', uuidParamSchema),
    async (c) => {
      const { id } = c.req.valid('param')
      await articleService.softDelete(id)
      // 写操作后清除缓存
      await cacheGuard.invalidate(`article:public:${id}`, 'articles:list:*')

      return c.json({ code: 200, message: '删除成功' })
    }
  )

  // ========== 恢复已删除文章 ==========
  .post('/:id/restore', authGuard, requirePermission('article:update'),
    zValidator('param', uuidParamSchema),
    async (c) => {
      const { id } = c.req.valid('param')
      await articleService.restore(id)

      return c.json({ code: 200, message: '恢复成功' })
    }
  )

  // ========== 批量操作 ==========
  .post('/batch', authGuard, requirePermission('article:update'),
    zValidator('json', batchSchema),
    async (c) => {
      const body = c.req.valid('json')
      const count = await articleService.batch(body)

      return c.json({ code: 200, message: `批量${body.action}成功，影响 ${count} 条` })
    }
  )
