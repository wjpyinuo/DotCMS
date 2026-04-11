/**
 * GraphQL 端点 — 轻量级查询 + 变更层
 *
 * 与 REST API 共存：
 *   REST → CRUD 操作（写入/简单读取）
 *   GraphQL → 复杂查询（嵌套/筛选/聚合）+ Mutations
 *
 * 端点：POST /api/graphql
 * 依赖：graphql（无需重量级框架）
 *
 * 关联数据通过 DataLoader 批量加载，避免 N+1 查询。
 */
import { Hono } from 'hono'
import { buildSchema, graphql, type GraphQLSchema } from 'graphql'
import { generateUlid } from '@dotcms/shared'
import { prisma } from '../utils/prisma-client'
import { logger } from '../utils/logger'
import { createLoaders, type Loaders } from '../graphql/loaders'

// ========== Schema 定义 ==========
const schema: GraphQLSchema = buildSchema(`
  type Query {
    articles(page: Int = 1, pageSize: Int = 20, categoryId: String, keyword: String, sortBy: String = "publishedAt", sortOrder: String = "desc", isTop: Boolean, isRecommend: Boolean): ArticleConnection!
    article(slug: String, id: String): Article
    categories(type: String = "article"): [Category!]!
    tags: [Tag!]!
    pages(status: Int): [Page!]!
    navigations(location: String = "header"): [Navigation!]!
    products(page: Int = 1, pageSize: Int = 20, categoryId: String): ProductConnection!
    product(id: String!): Product
    lotteryActivities(status: Int): [LotteryActivity!]!
    dashboardOverview: DashboardOverview!
    config(key: String!): ConfigValue
  }

  type Mutation {
    createArticle(input: ArticleInput!): Article!
    updateArticle(id: String!, input: ArticleInput!): Article!
    deleteArticle(id: String!): Boolean!
    createCategory(input: CategoryInput!): Category!
    createInquiry(input: InquiryInput!): Inquiry!
    createComment(input: CommentInput!): Comment!
    lotteryDraw(activityId: String!): LotteryDraw!
  }

  type ArticleConnection { items: [Article!]!, pagination: Pagination! }
  type ProductConnection { items: [Product!]!, pagination: Pagination! }
  type Pagination { page: Int!, pageSize: Int!, total: Int!, totalPages: Int! }

  type Article {
    id: String!, title: String!, slug: String!, excerpt: String!, content: String!,
    cover: String!, status: Int!, isTop: Boolean!, isRecommend: Boolean!, viewCount: Int!,
    seoTitle: String!, seoKeywords: String!, seoDesc: String!,
    publishedAt: String, createdAt: String!, updatedAt: String!,
    category: Category, author: Author, tags: [Tag!]!, skus: [ProductSku!]!
  }
  type Author { id: String!, nickname: String!, avatar: String! }
  type Category { id: String!, name: String!, slug: String!, parentId: String, path: String!, depth: Int!, type: String!, sortOrder: Int!, children: [Category!]!, articleCount: Int }
  type Tag { id: String!, name: String!, slug: String!, color: String! }
  type Page { id: String!, title: String!, slug: String!, content: String!, cover: String!, status: Int!, isHome: Boolean!, createdAt: String! }
  type Navigation { id: String!, name: String!, location: String!, items: String! }
  type Product { id: String!, name: String!, slug: String!, description: String!, cover: String!, price: Float!, categoryId: String, category: Category, skus: [ProductSku!]!, status: Int!, createdAt: String! }
  type ProductSku { id: String!, name: String!, price: Float!, stock: Int!, isActive: Boolean! }
  type Inquiry { id: String!, productId: String!, contactName: String!, contactPhone: String!, content: String!, status: Int!, createdAt: String! }
  type LotteryActivity { id: String!, name: String!, slug: String!, description: String!, cover: String!, startTime: String!, endTime: String!, status: Int!, drawCount: Int!, createdAt: String! }
  type LotteryDraw { id: String!, activityId: String!, prizeName: String!, isWin: Boolean!, createdAt: String! }
  type Comment { id: String!, articleId: String!, nickname: String!, content: String!, status: Int!, createdAt: String! }
  type DashboardOverview { articles: Int!, members: Int!, products: Int!, inquiries: Int!, comments: Int!, views: Int! }
  type ConfigValue { key: String!, value: String! }

  input ArticleInput { title: String!, content: String!, categoryId: String, excerpt: String, cover: String, status: Int, isTop: Boolean, isRecommend: Boolean, tagIds: [String!], seoTitle: String, seoKeywords: String, seoDesc: String }
  input CategoryInput { name: String!, slug: String!, parentId: String, type: String, sortOrder: Int }
  input InquiryInput { productId: String!, contactName: String!, contactPhone: String!, contactEmail: String, content: String! }
  input CommentInput { articleId: String!, nickname: String!, content: String! }
`)

// ========== Per-request DataLoader 实例 ==========
let _loaders: Loaders | null = null
function getLoaders(): Loaders {
  if (!_loaders) throw new Error('Loaders not initialized — must call with request context')
  return _loaders
}

// ========== Query Resolvers ==========
const rootValue = {
  // ---- Articles (使用 DataLoader 批量加载关联) ----
  articles: async (args: {
    page?: number
    pageSize?: number
    categoryId?: string
    keyword?: string
    sortBy?: string
    sortOrder?: string
    isTop?: boolean
    isRecommend?: boolean
  }) => {
    const {
      page = 1,
      pageSize = 20,
      categoryId,
      keyword,
      sortBy = 'publishedAt',
      sortOrder = 'desc',
      isTop,
      isRecommend,
    } = args
    const where: Record<string, unknown> = { deletedAt: null, status: 1 }
    if (categoryId) where.categoryId = categoryId
    if (typeof isTop === 'boolean') where.isTop = isTop
    if (typeof isRecommend === 'boolean') where.isRecommend = isRecommend
    if (keyword) where.OR = [{ title: { contains: keyword } }, { excerpt: { contains: keyword } }]
    const orderBy: Record<string, string> = { [sortBy]: sortOrder }
    const [items, total] = await Promise.all([
      prisma.article.findMany({ where, orderBy, skip: (page - 1) * pageSize, take: pageSize }),
      prisma.article.count({ where }),
    ])
    const loaders = getLoaders()
    // 批量加载关联数据（DataLoader 自动合并为 IN 查询）
    const [categories, authors, tagsList, skusList] = await Promise.all([
      Promise.all(items.map((a) => loaders.articleCategory.load(a.categoryId ?? ''))),
      Promise.all(items.map((a) => loaders.articleAuthor.load(a.authorId))),
      Promise.all(items.map((a) => loaders.articleTags.load(a.id))),
      Promise.all(items.map((a) => loaders.articleSkus.load(a.id))),
    ])
    return {
      items: items.map((a, i) => ({
        ...a,
        category: categories[i],
        author: authors[i],
        tags: tagsList[i],
        skus: skusList[i],
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt.toISOString(),
        publishedAt: a.publishedAt?.toISOString() ?? null,
      })),
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    }
  },

  article: async (args: { slug?: string; id?: string }) => {
    if (!args.slug && !args.id) return null
    const where: Record<string, unknown> = { deletedAt: null }
    if (args.id) where.id = args.id
    else where.slug = args.slug
    const article = await prisma.article.findFirst({ where })
    if (!article) return null
    prisma.article.update({ where: { id: article.id }, data: { viewCount: { increment: 1 } } }).catch(() => {})
    const loaders = getLoaders()
    const [category, author, tags, skus] = await Promise.all([
      loaders.articleCategory.load(article.categoryId ?? ''),
      loaders.articleAuthor.load(article.authorId),
      loaders.articleTags.load(article.id),
      loaders.articleSkus.load(article.id),
    ])
    return {
      ...article,
      category,
      author,
      tags,
      skus,
      createdAt: article.createdAt.toISOString(),
      updatedAt: article.updatedAt.toISOString(),
      publishedAt: article.publishedAt?.toISOString() ?? null,
    }
  },

  categories: async (args: { type?: string }) => {
    const where: Record<string, unknown> = {}
    if (args.type) where.type = args.type
    const categories = await prisma.category.findMany({ where, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] })
    const loaders = getLoaders()
    const counts = await Promise.all(categories.map((c) => loaders.categoryArticleCount.load(c.id)))
    const countMap = new Map(categories.map((c, i) => [c.id, counts[i]]))
    function buildTree(items: typeof categories, parentId: string | null = null): any[] {
      return items
        .filter((i) => i.parentId === parentId)
        .map((i) => ({
          ...i,
          createdAt: i.createdAt.toISOString(),
          updatedAt: i.updatedAt.toISOString(),
          articleCount: countMap.get(i.id) || 0,
          children: buildTree(items, i.id),
        }))
    }
    return buildTree(categories)
  },

  tags: async () =>
    (await prisma.tag.findMany({ orderBy: { createdAt: 'desc' } })).map((t) => ({
      ...t,
      createdAt: t.createdAt.toISOString(),
    })),
  pages: async (args: { status?: number }) => {
    const where: Record<string, unknown> = {}
    if (args.status !== undefined) where.status = args.status
    return (await prisma.page.findMany({ where, orderBy: { createdAt: 'desc' } })).map((p) => ({
      ...p,
      createdAt: p.createdAt.toISOString(),
    }))
  },
  navigations: async (args: { location?: string }) => {
    const where: Record<string, unknown> = {}
    if (args.location) where.location = args.location
    return (await prisma.navigation.findMany({ where })).map((n) => ({ ...n, items: JSON.stringify(n.items) }))
  },

  // ---- Products (使用 DataLoader 批量加载关联) ----
  products: async (args: { page?: number; pageSize?: number; categoryId?: string }) => {
    const { page = 1, pageSize = 20, categoryId } = args
    const where: Record<string, unknown> = { deletedAt: null, status: 1 }
    if (categoryId) where.categoryId = categoryId
    const [items, total] = await Promise.all([
      prisma.product.findMany({ where, skip: (page - 1) * pageSize, take: pageSize }),
      prisma.product.count({ where }),
    ])
    const loaders = getLoaders()
    const [categories, skusList] = await Promise.all([
      Promise.all(items.map((p) => loaders.productCategory.load(p.categoryId ?? ''))),
      Promise.all(items.map((p) => loaders.productSkus.load(p.id))),
    ])
    return {
      items: items.map((p, i) => ({
        ...p,
        category: categories[i],
        skus: skusList[i],
        createdAt: p.createdAt.toISOString(),
      })),
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    }
  },

  product: async (args: { id: string }) => {
    const product = await prisma.product.findFirst({ where: { id: args.id, deletedAt: null } })
    if (!product) return null
    const loaders = getLoaders()
    const [category, skus] = await Promise.all([
      loaders.productCategory.load(product.categoryId ?? ''),
      loaders.productSkus.load(product.id),
    ])
    return { ...product, category, skus, createdAt: product.createdAt.toISOString() }
  },

  // ---- Lottery ----
  lotteryActivities: async (args: { status?: number }) => {
    const where: Record<string, unknown> = { deletedAt: null }
    if (args.status !== undefined) where.status = args.status
    return (await prisma.lotteryActivity.findMany({ where, orderBy: { createdAt: 'desc' } })).map((a) => ({
      ...a,
      startTime: a.startTime.toISOString(),
      endTime: a.endTime.toISOString(),
      createdAt: a.createdAt.toISOString(),
    }))
  },

  // ---- Dashboard ----
  dashboardOverview: async () => {
    const [articles, members, products, inquiries, comments] = await Promise.all([
      prisma.article.count({ where: { deletedAt: null } }),
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.product.count({ where: { deletedAt: null } }),
      prisma.inquiry.count({ where: { deletedAt: null } }),
      prisma.comment.count({ where: { deletedAt: null } }),
    ])
    const views = await prisma.article.aggregate({ where: { deletedAt: null }, _sum: { viewCount: true } })
    return { articles, members, products, inquiries, comments, views: views._sum.viewCount || 0 }
  },

  // ---- Config ----
  config: async (args: { key: string }) => {
    const cfg = await prisma.config.findUnique({ where: { key: args.key } })
    return cfg ? { key: cfg.key, value: cfg.value } : null
  },

  // ========== Mutation Resolvers ==========
  createArticle: async (args: { input: any }) => {
    const { input } = args
    const slug =
      input.title
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
        .replace(/^-|-$/g, '') || generateUlid()
    const article = await prisma.article.create({
      data: {
        id: generateUlid(),
        title: input.title,
        slug,
        content: input.content,
        excerpt: input.excerpt || '',
        cover: input.cover || '',
        categoryId: input.categoryId,
        status: input.status ?? 0,
        isTop: input.isTop ?? false,
        isRecommend: input.isRecommend ?? false,
        authorId: 'system',
        seoTitle: input.seoTitle || '',
        seoKeywords: input.seoKeywords || '',
        seoDesc: input.seoDesc || '',
        ...(input.tagIds?.length ? { tags: { connect: input.tagIds.map((id: string) => ({ id })) } } : {}),
      },
      include: { category: true, author: true, tags: true, skus: true },
    })
    return {
      ...article,
      createdAt: article.createdAt.toISOString(),
      updatedAt: article.updatedAt.toISOString(),
      publishedAt: article.publishedAt?.toISOString() ?? null,
    }
  },

  updateArticle: async (args: { id: string; input: any }) => {
    const { id, input } = args
    const article = await prisma.article.update({
      where: { id },
      data: {
        title: input.title,
        content: input.content,
        excerpt: input.excerpt,
        cover: input.cover,
        categoryId: input.categoryId,
        status: input.status,
        isTop: input.isTop,
        isRecommend: input.isRecommend,
        seoTitle: input.seoTitle,
        seoKeywords: input.seoKeywords,
        seoDesc: input.seoDesc,
        ...(input.tagIds ? { tags: { set: input.tagIds.map((id: string) => ({ id })) } } : {}),
      },
      include: { category: true, author: true, tags: true, skus: true },
    })
    return {
      ...article,
      createdAt: article.createdAt.toISOString(),
      updatedAt: article.updatedAt.toISOString(),
      publishedAt: article.publishedAt?.toISOString() ?? null,
    }
  },

  deleteArticle: async (args: { id: string }) => {
    await prisma.article.update({ where: { id: args.id }, data: { deletedAt: new Date() } })
    return true
  },

  createCategory: async (args: { input: any }) => {
    const { input } = args
    const cat = await prisma.category.create({
      data: {
        id: generateUlid(),
        name: input.name,
        slug: input.slug,
        parentId: input.parentId,
        type: input.type || 'article',
        sortOrder: input.sortOrder ?? 0,
      },
    })
    return {
      ...cat,
      createdAt: cat.createdAt.toISOString(),
      updatedAt: cat.updatedAt.toISOString(),
      children: [],
      articleCount: 0,
    }
  },

  createInquiry: async (args: { input: any }) => {
    const { input } = args
    const inquiry = await prisma.inquiry.create({
      data: {
        id: generateUlid(),
        productId: input.productId,
        contactName: input.contactName,
        contactPhone: input.contactPhone,
        contactEmail: input.contactEmail || '',
        content: input.content,
      },
    })
    return { ...inquiry, createdAt: inquiry.createdAt.toISOString() }
  },

  createComment: async (args: { input: any }) => {
    const { input } = args
    const comment = await prisma.comment.create({
      data: { id: generateUlid(), articleId: input.articleId, nickname: input.nickname, content: input.content },
    })
    return { ...comment, createdAt: comment.createdAt.toISOString() }
  },

  lotteryDraw: async (args: { activityId: string }) => {
    const draw = await prisma.lotteryDraw.create({
      data: {
        id: generateUlid(),
        activityId: args.activityId,
        userId: 'anonymous',
        prizeName: '谢谢参与',
        isWin: false,
      },
    })
    return { ...draw, createdAt: draw.createdAt.toISOString() }
  },
}

// ========== Hono 路由 ==========
export const graphqlRoutes = new Hono()
  .post('/', async (c) => {
    try {
      // 每个请求创建独立的 DataLoader 实例
      _loaders = createLoaders()

      const body = await c.req.json()
      const { query, variables, operationName } = body
      if (!query || typeof query !== 'string') return c.json({ errors: [{ message: '缺少 query 字段' }] }, 400)

      const result = await graphql({ schema, source: query, rootValue, variableValues: variables, operationName })
      if (result.errors?.length) logger.warn(`[GraphQL] 查询错误: ${result.errors.map((e) => e.message).join(', ')}`)
      return c.json(result)
    } catch (err: unknown) {
      if (err instanceof SyntaxError) return c.json({ errors: [{ message: '请求体不是有效 JSON' }] }, 400)
      logger.error('[GraphQL] 服务端错误:', err)
      return c.json({ errors: [{ message: '服务器内部错误' }] }, 500)
    } finally {
      _loaders = null
    }
  })
  .get('/', (c) => {
    if (process.env.NODE_ENV === 'production') return c.json({ message: 'GraphQL Playground 仅在开发环境可用' }, 404)
    return c.html(
      `<!DOCTYPE html><html><head><title>DotCMS GraphQL</title></head><body><h2>DotCMS GraphQL</h2><p>POST /api/graphql</p><pre>{ articles(page: 1, pageSize: 5) { items { id title slug } pagination { total } } }</pre></body></html>`,
    )
  })
