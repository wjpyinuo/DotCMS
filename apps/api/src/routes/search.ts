/**
 * 搜索路由 — 全文搜索 API
 *
 * GET /api/v1/search?q=关键词&page=1&limit=20&categoryId=xxx&sortBy=publishedAt:desc
 */
import { Hono } from 'hono'
import { z } from 'zod'
import { zValidator } from '@hono/zod-validator'
import { searchArticles, isSearchHealthy } from '../services/search'
import { AppError } from '../utils/errors'

const searchQuerySchema = z.object({
  q: z.string().min(1, '搜索关键词不能为空').max(200),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  categoryId: z.string().uuid().optional(),
  sortBy: z.enum(['publishedAt:desc', 'publishedAt:asc', 'viewCount:desc', '_score:desc']).optional(),
})

export const searchRoutes = new Hono()
  // 全文搜索
  .get('/', zValidator('query', searchQuerySchema), async (c) => {
    const params = c.req.valid('query')
    const healthy = await isSearchHealthy()

    if (!healthy) {
      // 回退到 SQL LIKE 搜索
      const { prisma } = await import('@dotcms/db')
      const { q, page, limit, categoryId } = params

      const where: Record<string, unknown> = {
        status: 1,
        deletedAt: null,
        OR: [
          { title: { contains: q } },
          { excerpt: { contains: q } },
          { content: { contains: q } },
        ],
      }
      if (categoryId) where.categoryId = categoryId

      const [items, total] = await Promise.all([
        prisma.article.findMany({
          where,
          select: {
            id: true, title: true, slug: true, excerpt: true, cover: true,
            categoryId: true, isTop: true, isRecommend: true, viewCount: true,
            publishedAt: true,
          },
          orderBy: { publishedAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.article.count({ where }),
      ])

      return c.json({
        code: 200,
        data: {
          hits: items,
          totalHits: total,
          totalPages: Math.ceil(total / limit),
          currentPage: page,
          processingTimeMs: 0,
          source: 'sql', // 标识来源，方便客户端提示
        },
      })
    }

    const result = await searchArticles(params)
    return c.json({
      code: 200,
      data: { ...result, source: 'meilisearch' },
    })
  })

  // 搜索服务健康检查
  .get('/health', async (c) => {
    const healthy = await isSearchHealthy()
    return c.json({
      code: 200,
      data: { healthy, service: 'meilisearch' },
    })
  })
