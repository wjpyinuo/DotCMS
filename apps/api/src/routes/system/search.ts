/**
 * 搜索路由 — 全文搜索 + 自动补全 + Facet
 *
 * GET /api/v1/search?q=关键词&page=1&limit=20&scope=articles&categoryId=xxx
 * GET /api/v1/search/suggest?q=关键词
 */
import { Hono } from 'hono'
import { z } from 'zod'
import { zValidator } from '@hono/zod-validator'
import { ulidSchema } from '@dotcms/shared/schemas'
import { search, suggest, isSearchHealthy } from '../../services/search'
import { searchRepository } from '../../repositories/search.repository'

const searchQuerySchema = z.object({
  q: z.string().min(1, '搜索关键词不能为空').max(200),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  scope: z.enum(['all', 'articles', 'pages', 'products', 'categories']).default('all'),
  categoryId: ulidSchema.optional(),
  sortBy: z.enum(['publishedAt:desc', 'publishedAt:asc', 'viewCount:desc', '_score:desc', 'price:asc', 'price:desc']).optional(),
})

const suggestQuerySchema = z.object({
  q: z.string().min(1).max(200),
  limit: z.coerce.number().int().min(1).max(20).default(8),
})

export const searchRoutes = new Hono()
  // 全文搜索（多实体 + Facet）
  .get('/', zValidator('query', searchQuerySchema), async (c) => {
    const params = c.req.valid('query')
    const healthy = await isSearchHealthy()

    if (!healthy) {
      // 回退到 SQL LIKE 搜索
      const { q, page, limit, categoryId } = params
      const where: Record<string, unknown> = { status: 1, deletedAt: null }
      if (categoryId) where.categoryId = categoryId

      const [items, total] = await Promise.all([
        searchRepository.searchArticles(q, where, (page - 1) * limit, limit),
        searchRepository.countArticles(q, where),
      ])

      return c.json({
        code: 200,
        data: {
          hits: items, totalHits: total, totalPages: Math.ceil(total / limit),
          currentPage: page, processingTimeMs: 0, source: 'sql',
        },
      })
    }

    const result = await search(params)
    return c.json({ code: 200, data: result })
  })

  // 自动补全
  .get('/suggest', zValidator('query', suggestQuerySchema), async (c) => {
    const { q, limit } = c.req.valid('query')
    const healthy = await isSearchHealthy()

    if (!healthy) {
      // SQL fallback: 前缀匹配
      const items = await searchRepository.searchArticles(q, { status: 1, deletedAt: null }, 0, limit)
      return c.json({
        code: 200,
        data: { suggestions: items.map((i: Record<string, unknown>) => i.title).filter(Boolean) },
      })
    }

    const suggestions = await suggest(q, limit)
    return c.json({ code: 200, data: { suggestions } })
  })

  // 搜索服务健康检查
  .get('/health', async (c) => {
    const healthy = await isSearchHealthy()
    return c.json({ code: 200, data: { healthy, service: 'meilisearch' } })
  })
