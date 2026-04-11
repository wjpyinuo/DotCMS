/**
 * GraphQL 端点 — 轻量级查询层
 *
 * 提供复杂查询能力，与 REST API 共存：
 *   REST → CRUD 操作（写入/简单读取）
 *   GraphQL → 复杂查询（嵌套/筛选/聚合）
 *
 * 端点：POST /api/graphql
 * 依赖：graphql（无需重量级框架）
 */
import { Hono } from 'hono'
import { buildSchema, graphql, type GraphQLSchema } from 'graphql'
import { prisma } from '../utils/prisma-client'
import { logger } from '../utils/logger'

// ========== Schema 定义 ==========
const schema: GraphQLSchema = buildSchema(`
  type Query {
    """文章列表（支持筛选/分页/排序）"""
    articles(
      page: Int = 1
      pageSize: Int = 20
      categoryId: String
      keyword: String
      sortBy: String = "publishedAt"
      sortOrder: String = "desc"
      isTop: Boolean
      isRecommend: Boolean
    ): ArticleConnection!

    """文章详情（按 slug 或 id）"""
    article(slug: String, id: String): Article

    """分类树"""
    categories(type: String = "article"): [Category!]!

    """标签列表"""
    tags: [Tag!]!

    """页面列表"""
    pages(status: Int): [Page!]!

    """导航菜单"""
    navigations(location: String = "header"): [Navigation!]!
  }

  type ArticleConnection {
    items: [Article!]!
    pagination: Pagination!
  }

  type Pagination {
    page: Int!
    pageSize: Int!
    total: Int!
    totalPages: Int!
  }

  type Article {
    id: String!
    title: String!
    slug: String!
    excerpt: String!
    content: String!
    cover: String!
    status: Int!
    isTop: Boolean!
    isRecommend: Boolean!
    viewCount: Int!
    seoTitle: String!
    seoKeywords: String!
    seoDesc: String!
    publishedAt: String
    createdAt: String!
    updatedAt: String!
    category: Category
    author: Author
    tags: [Tag!]!
    skus: [ProductSku!]!
  }

  type Author {
    id: String!
    nickname: String!
    avatar: String!
  }

  type Category {
    id: String!
    name: String!
    slug: String!
    parentId: String
    path: String!
    depth: Int!
    type: String!
    sortOrder: Int!
    children: [Category!]!
    articleCount: Int
  }

  type Tag {
    id: String!
    name: String!
    slug: String!
    color: String!
  }

  type Page {
    id: String!
    title: String!
    slug: String!
    content: String!
    cover: String!
    status: Int!
    isHome: Boolean!
    createdAt: String!
  }

  type Navigation {
    id: String!
    name: String!
    location: String!
    items: String!
  }

  type ProductSku {
    id: String!
    name: String!
    price: Float!
    stock: Int!
    isActive: Boolean!
  }
`)

// ========== Resolver ==========
const rootValue = {
  articles: async (args: {
    page?: number; pageSize?: number; categoryId?: string; keyword?: string
    sortBy?: string; sortOrder?: string; isTop?: boolean; isRecommend?: boolean
  }) => {
    const { page = 1, pageSize = 20, categoryId, keyword, sortBy = 'publishedAt', sortOrder = 'desc', isTop, isRecommend } = args

    const where: Record<string, unknown> = { deletedAt: null, status: 1 }
    if (categoryId) where.categoryId = categoryId
    if (typeof isTop === 'boolean') where.isTop = isTop
    if (typeof isRecommend === 'boolean') where.isRecommend = isRecommend
    if (keyword) {
      where.OR = [
        { title: { contains: keyword } },
        { excerpt: { contains: keyword } },
      ]
    }

    const orderBy: Record<string, string> = {}
    orderBy[sortBy] = sortOrder

    const [items, total] = await Promise.all([
      prisma.article.findMany({
        where, orderBy, skip: (page - 1) * pageSize, take: pageSize,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          author: { select: { id: true, nickname: true, avatar: true } },
          tags: { select: { id: true, name: true, slug: true, color: true } },
          skus: { where: { isActive: true }, select: { id: true, name: true, price: true, stock: true, isActive: true } },
        },
      }),
      prisma.article.count({ where }),
    ])

    return {
      items: items.map(a => ({ ...a, createdAt: a.createdAt.toISOString(), updatedAt: a.updatedAt.toISOString(), publishedAt: a.publishedAt?.toISOString() ?? null })),
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    }
  },

  article: async (args: { slug?: string; id?: string }) => {
    if (!args.slug && !args.id) return null
    const where: Record<string, unknown> = { deletedAt: null }
    if (args.id) where.id = args.id
    else where.slug = args.slug

    const article = await prisma.article.findFirst({
      where,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        author: { select: { id: true, nickname: true, avatar: true } },
        tags: { select: { id: true, name: true, slug: true, color: true } },
        skus: { where: { isActive: true }, select: { id: true, name: true, price: true, stock: true, isActive: true } },
      },
    })
    if (!article) return null

    // 增加浏览量（fire-and-forget）
    prisma.article.update({ where: { id: article.id }, data: { viewCount: { increment: 1 } } }).catch(() => {})

    return { ...article, createdAt: article.createdAt.toISOString(), updatedAt: article.updatedAt.toISOString(), publishedAt: article.publishedAt?.toISOString() ?? null }
  },

  categories: async (args: { type?: string }) => {
    const where: Record<string, unknown> = {}
    if (args.type) where.type = args.type

    const categories = await prisma.category.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    })

    // 统计文章数
    const counts = await prisma.article.groupBy({
      by: ['categoryId'],
      where: { deletedAt: null, status: 1 },
      _count: { id: true },
    })
    const countMap = new Map(counts.map(c => [c.categoryId, c._count.id]))

    function buildTree(items: typeof categories, parentId: string | null = null): typeof categories {
      return items
        .filter(i => i.parentId === parentId)
        .map(i => ({
          ...i,
          createdAt: i.createdAt.toISOString(),
          updatedAt: i.updatedAt.toISOString(),
          articleCount: countMap.get(i.id) || 0,
          children: buildTree(items, i.id),
        }))
    }
    return buildTree(categories)
  },

  tags: async () => {
    const tags = await prisma.tag.findMany({ orderBy: { createdAt: 'desc' } })
    return tags.map(t => ({ ...t, createdAt: t.createdAt.toISOString() }))
  },

  pages: async (args: { status?: number }) => {
    const where: Record<string, unknown> = {}
    if (args.status !== undefined) where.status = args.status
    const pages = await prisma.page.findMany({ where, orderBy: { createdAt: 'desc' } })
    return pages.map(p => ({ ...p, createdAt: p.createdAt.toISOString() }))
  },

  navigations: async (args: { location?: string }) => {
    const where: Record<string, unknown> = {}
    if (args.location) where.location = args.location
    const navs = await prisma.navigation.findMany({ where })
    return navs.map(n => ({ ...n, items: JSON.stringify(n.items) }))
  },
}

// ========== Hono 路由 ==========
export const graphqlRoutes = new Hono()
  .post('/', async (c) => {
    try {
      const body = await c.req.json()
      const { query, variables, operationName } = body

      if (!query || typeof query !== 'string') {
        return c.json({ errors: [{ message: '缺少 query 字段' }] }, 400)
      }

      const result = await graphql({ schema, source: query, rootValue, variableValues: variables, operationName })

      if (result.errors && result.errors.length > 0) {
        logger.warn(`[GraphQL] 查询错误: ${result.errors.map(e => e.message).join(', ')}`)
      }

      return c.json(result)
    } catch (err: unknown) {
      if (err instanceof SyntaxError) {
        return c.json({ errors: [{ message: '请求体不是有效 JSON' }] }, 400)
      }
      logger.error('[GraphQL] 服务端错误:', err)
      return c.json({ errors: [{ message: '服务器内部错误' }] }, 500)
    }
  })
  // GraphQL Playground（开发环境）
  .get('/', (c) => {
    if (process.env.NODE_ENV === 'production') {
      return c.json({ message: 'GraphQL Playground 仅在开发环境可用' }, 404)
    }
    return c.html(`<!DOCTYPE html>
<html><head><title>DotCMS GraphQL</title>
<style>body{margin:0;font-family:system-ui}# playground{height:100vh}</style>
</head><body>
<div id="playground">使用 POST /api/graphql 发送查询。示例：<pre>
{
  articles(page: 1, pageSize: 5) {
    items { id title slug cover publishedAt category { name } author { nickname } }
    pagination { total totalPages }
  }
}
</pre></div>
</body></html>`)
  })
