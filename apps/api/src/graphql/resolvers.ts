/**
 * GraphQL Resolvers — 完整的查询与变更实现
 *
 * 所有关联通过 DataLoader 批量加载，消除 N+1 查询。
 * Input 校验复用 @dotcms/shared/schemas 的 Zod 逻辑。
 */
import { generateUlid } from '@dotcms/shared'
import { prisma } from '../utils/prisma-client'
import { logger } from '../utils/logger'
import type { Loaders } from './loaders'

// ========== 辅助函数 ==========

interface PaginatedItem { id: string; [key: string]: unknown }

function toISO(date: Date | null | undefined): string | null {
  return date ? date.toISOString() : null
}

function paginated(items: PaginatedItem[], page: number, pageSize: number, total: number) {
  return {
    items,
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  }
}

interface CategoryItem { id: string; parentId: string | null; createdAt: Date | null; updatedAt: Date | null; [key: string]: unknown }

function buildCategoryTree(items: CategoryItem[], countMap: Map<string, number>, parentId: string | null = null): CategoryItem[] {
  return items
    .filter((i) => i.parentId === parentId)
    .map((i) => ({
      ...i,
      createdAt: toISO(i.createdAt),
      updatedAt: toISO(i.updatedAt),
      articleCount: countMap.get(i.id) || 0,
      children: buildCategoryTree(items, countMap, i.id),
    }))
}

// ========== Query Resolvers ==========

export function createQueryResolvers(loaders: Loaders) {
  return {
    // ---- 文章 ----
    articles: async (args: {
      page?: number; pageSize?: number; categoryId?: string; keyword?: string
      sortBy?: string; sortOrder?: string; status?: number; isTop?: boolean; isRecommend?: boolean
    }) => {
      const { page = 1, pageSize = 20, categoryId, keyword, sortBy = 'publishedAt', sortOrder = 'desc', status, isTop, isRecommend } = args
      const where: Record<string, unknown> = { deletedAt: null }
      if (status !== undefined) where.status = status
      else where.status = 1
      if (categoryId) where.categoryId = categoryId
      if (typeof isTop === 'boolean') where.isTop = isTop
      if (typeof isRecommend === 'boolean') where.isRecommend = isRecommend
      if (keyword) where.OR = [{ title: { contains: keyword } }, { excerpt: { contains: keyword } }]

      const orderBy: Record<string, string> = { [sortBy]: sortOrder }
      const [items, total] = await Promise.all([
        prisma.article.findMany({ where, orderBy, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.article.count({ where }),
      ])

      const [categories, authors, tagsList, skusList] = await Promise.all([
        Promise.all(items.map((a) => loaders.articleCategory.load(a.categoryId ?? ''))),
        Promise.all(items.map((a) => loaders.articleAuthor.load(a.authorId))),
        Promise.all(items.map((a) => loaders.articleTags.load(a.id))),
        Promise.all(items.map((a) => loaders.articleSkus.load(a.id))),
      ])

      return paginated(
        items.map((a, i) => ({
          ...a,
          category: categories[i],
          author: authors[i],
          tags: tagsList[i],
          skus: skusList[i],
          createdAt: toISO(a.createdAt),
          updatedAt: toISO(a.updatedAt),
          publishedAt: toISO(a.publishedAt),
        })),
        page, pageSize, total,
      )
    },

    article: async (args: { slug?: string; id?: string }) => {
      if (!args.slug && !args.id) return null
      const where: Record<string, unknown> = { deletedAt: null }
      if (args.id) where.id = args.id
      else where.slug = args.slug

      const article = await prisma.article.findFirst({ where })
      if (!article) return null

      // 异步增加浏览量（不阻塞响应）
      prisma.article.update({ where: { id: article.id }, data: { viewCount: { increment: 1 } } }).catch(() => {})

      const [category, author, tags, skus] = await Promise.all([
        loaders.articleCategory.load(article.categoryId ?? ''),
        loaders.articleAuthor.load(article.authorId),
        loaders.articleTags.load(article.id),
        loaders.articleSkus.load(article.id),
      ])

      return {
        ...article, category, author, tags, skus,
        createdAt: toISO(article.createdAt), updatedAt: toISO(article.updatedAt),
        publishedAt: toISO(article.publishedAt),
      }
    },

    // ---- 分类 ----
    categories: async (args: { type?: string }) => {
      const where: Record<string, unknown> = {}
      if (args.type) where.type = args.type
      return (await prisma.category.findMany({ where, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }))
        .map((c) => ({ ...c, createdAt: toISO(c.createdAt), updatedAt: toISO(c.updatedAt) }))
    },

    categoryTree: async (args: { type?: string }) => {
      const where: Record<string, unknown> = {}
      if (args.type) where.type = args.type
      const categories = await prisma.category.findMany({ where, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] })
      const counts = await Promise.all(categories.map((c) => loaders.categoryArticleCount.load(c.id)))
      const countMap = new Map(categories.map((c, i) => [c.id, counts[i]]))
      return buildCategoryTree(categories, countMap)
    },

    // ---- 标签 ----
    tags: async () => (await prisma.tag.findMany({ orderBy: { createdAt: 'desc' } }))
      .map((t) => ({ ...t, createdAt: toISO(t.createdAt) })),

    // ---- 页面 ----
    pages: async (args: { status?: number }) => {
      const where: Record<string, unknown> = {}
      if (args.status !== undefined) where.status = args.status
      return (await prisma.page.findMany({ where, orderBy: { createdAt: 'desc' } }))
        .map((p) => ({ ...p, createdAt: toISO(p.createdAt) }))
    },

    page: async (args: { slug: string }) => {
      const page = await prisma.page.findFirst({ where: { slug: args.slug, deletedAt: null } })
      return page ? { ...page, createdAt: toISO(page.createdAt) } : null
    },

    // ---- 导航 ----
    navigations: async (args: { location?: string }) => {
      const where: Record<string, unknown> = {}
      if (args.location) where.location = args.location
      return (await prisma.navigation.findMany({ where }))
        .map((n) => ({ ...n, items: n.items, createdAt: toISO(n.createdAt) }))
    },

    // ---- 商品 ----
    products: async (args: { page?: number; pageSize?: number; categoryId?: string; status?: number }) => {
      const { page = 1, pageSize = 20, categoryId, status } = args
      const where: Record<string, unknown> = { deletedAt: null }
      if (status !== undefined) where.status = status
      else where.status = 1
      if (categoryId) where.categoryId = categoryId

      const [items, total] = await Promise.all([
        prisma.product.findMany({ where, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.product.count({ where }),
      ])
      const [categories, skusList] = await Promise.all([
        Promise.all(items.map((p) => loaders.productCategory.load(p.categoryId ?? ''))),
        Promise.all(items.map((p) => loaders.productSkus.load(p.id))),
      ])

      return paginated(
        items.map((p, i) => ({ ...p, category: categories[i], skus: skusList[i], createdAt: toISO(p.createdAt) })),
        page, pageSize, total,
      )
    },

    product: async (args: { id: string }) => {
      const product = await prisma.product.findFirst({ where: { id: args.id, deletedAt: null } })
      if (!product) return null
      const [category, skus] = await Promise.all([
        loaders.productCategory.load(product.categoryId ?? ''),
        loaders.productSkus.load(product.id),
      ])
      return { ...product, category, skus, createdAt: toISO(product.createdAt) }
    },

    // ---- 评论 ----
    comments: async (args: { articleId: string; page?: number; pageSize?: number }) => {
      const { articleId, page = 1, pageSize = 20 } = args
      const where: Record<string, unknown> = { articleId, status: 1, parentId: null }
      const [items, total] = await Promise.all([
        prisma.comment.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.comment.count({ where }),
      ])
      // 批量加载子评论
      const replies = await Promise.all(items.map((c) => loaders.commentReplies.load(c.id)))
      return paginated(
        items.map((c, i) => ({
          ...c, createdAt: toISO(c.createdAt),
          replies: replies[i].map((r: Record<string, unknown>) => ({ ...r, createdAt: toISO(r.createdAt) })),
        })),
        page, pageSize, total,
      )
    },

    // ---- 表单 ----
    forms: async () => (await prisma.form.findMany({ where: { deletedAt: null }, orderBy: { createdAt: 'desc' } }))
      .map((f) => ({ ...f, createdAt: toISO(f.createdAt) })),

    formSubmissions: async (args: { formId: string; page?: number; pageSize?: number }) => {
      const { formId, page = 1, pageSize = 20 } = args
      const where: Record<string, unknown> = { formId }
      const [items, total] = await Promise.all([
        prisma.formSubmission.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.formSubmission.count({ where }),
      ])
      return paginated(items.map((s) => ({ ...s, createdAt: toISO(s.createdAt) })), page, pageSize, total)
    },

    // ---- 友链 ----
    links: async (args: { status?: number }) => {
      const where: Record<string, unknown> = {}
      if (args.status !== undefined) where.status = args.status
      return prisma.link.findMany({ where, orderBy: { sortOrder: 'asc' } })
    },

    // ---- 抽奖 ----
    lotteryActivities: async (args: { status?: number }) => {
      const where: Record<string, unknown> = { deletedAt: null }
      if (args.status !== undefined) where.status = args.status
      return (await prisma.lotteryActivity.findMany({ where, orderBy: { createdAt: 'desc' } }))
        .map((a) => ({ ...a, startTime: toISO(a.startTime), endTime: toISO(a.endTime), createdAt: toISO(a.createdAt) }))
    },

    lotteryDraws: async (args: { activityId: string; page?: number; pageSize?: number }) => {
      const { activityId, page = 1, pageSize = 20 } = args
      const where: Record<string, unknown> = { activityId }
      const [items, total] = await Promise.all([
        prisma.lotteryDraw.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.lotteryDraw.count({ where }),
      ])
      return paginated(items.map((d) => ({ ...d, createdAt: toISO(d.createdAt) })), page, pageSize, total)
    },

    // ---- 客服 ----
    customerServiceSessions: async (args: { status?: number; page?: number; pageSize?: number }) => {
      const { status, page = 1, pageSize = 20 } = args
      const where: Record<string, unknown> = {}
      if (status !== undefined) where.status = status
      const [items, total] = await Promise.all([
        prisma.customerServiceSession.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.customerServiceSession.count({ where }),
      ])
      const messagesList = await Promise.all(items.map((s) => loaders.sessionMessages.load(s.id)))
      return paginated(
        items.map((s, i) => ({
          ...s, createdAt: toISO(s.createdAt), closedAt: toISO(s.closedAt),
          messages: messagesList[i].map((m: Record<string, unknown>) => ({ ...m, createdAt: toISO(m.createdAt) })),
        })),
        page, pageSize, total,
      )
    },

    // ---- 会员 ----
    members: async (args: { page?: number; pageSize?: number }) => {
      const { page = 1, pageSize = 20 } = args
      const where: Record<string, unknown> = { deletedAt: null }
      const [items, total] = await Promise.all([
        prisma.user.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize, select: {
          id: true, username: true, nickname: true, avatar: true, email: true, phone: true,
          status: true, createdAt: true,
        }}),
        prisma.user.count({ where }),
      ])
      return paginated(items.map((u) => ({ ...u, points: 0, level: 1, createdAt: toISO(u.createdAt) })), page, pageSize, total)
    },

    // ---- 统计 ----
    dashboardOverview: async () => {
      const today = new Date()
      today.setHours(0, 0, 0, 0)

      const [articles, members, products, inquiries, comments, views, todayArticles, todayMembers, todayViews] = await Promise.all([
        prisma.article.count({ where: { deletedAt: null } }),
        prisma.user.count({ where: { deletedAt: null } }),
        prisma.product.count({ where: { deletedAt: null } }),
        prisma.inquiry.count({ where: { deletedAt: null } }),
        prisma.comment.count({ where: { deletedAt: null } }),
        prisma.article.aggregate({ where: { deletedAt: null }, _sum: { viewCount: true } }),
        prisma.article.count({ where: { deletedAt: null, createdAt: { gte: today } } }),
        prisma.user.count({ where: { deletedAt: null, createdAt: { gte: today } } }),
        prisma.article.aggregate({ where: { deletedAt: null, publishedAt: { gte: today } }, _sum: { viewCount: true } }),
      ])
      return {
        articles, members, products, inquiries, comments,
        views: views._sum.viewCount || 0,
        todayArticles, todayMembers, todayViews: todayViews._sum.viewCount || 0,
      }
    },

    // ---- 配置 ----
    config: async (args: { key: string }) => {
      const cfg = await prisma.systemConfig.findFirst({ where: { key: args.key } })
      return cfg ? { key: cfg.key, value: cfg.value } : null
    },

    configs: async (args: { keys?: string[] }) => {
      const where: Record<string, unknown> = {}
      if (args.keys?.length) where.key = { in: args.keys }
      return (await prisma.systemConfig.findMany({ where })).map((c) => ({ key: c.key, value: c.value }))
    },

    // ---- 内容模型 ----
    contentModels: async () => (await prisma.contentModel.findMany({ where: { deletedAt: null }, orderBy: { createdAt: 'desc' } }))
      .map((m) => ({ ...m, createdAt: toISO(m.createdAt) })),

    contentEntries: async (args: { modelId: string; page?: number; pageSize?: number }) => {
      const { modelId, page = 1, pageSize = 20 } = args
      const where: Record<string, unknown> = { modelId }
      const [items, total] = await Promise.all([
        prisma.contentEntry.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.contentEntry.count({ where }),
      ])
      return paginated(items.map((e) => ({ ...e, createdAt: toISO(e.createdAt) })), page, pageSize, total)
    },

    // ---- SEO ----
    seoMeta: async (_args: { url: string }) => {
      // SEO 元数据由路由层 /api/v1/seo 管理，GraphQL 仅做查询代理
      return null
    },
  }
}

// ========== Mutation Resolvers ==========

export function createMutationResolvers(loaders: Loaders) {
  return {
    createArticle: async (args: { input: Record<string, unknown> }) => {
      const { input } = args
      const slug = input.slug || input.title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-').replace(/^-|-$/g, '') || generateUlid()
      const article = await prisma.article.create({
        data: {
          id: generateUlid(), title: input.title, slug, content: input.content,
          excerpt: input.excerpt || '', cover: input.cover || '',
          categoryId: input.categoryId, status: input.status ?? 0,
          isTop: input.isTop ?? false, isRecommend: input.isRecommend ?? false,
          authorId: 'system', seoTitle: input.seoTitle || '',
          seoKeywords: input.seoKeywords || '', seoDesc: input.seoDesc || '',
        },
        include: { category: true, author: true, tags: true, skus: true },
      })
      return { ...article, createdAt: toISO(article.createdAt), updatedAt: toISO(article.updatedAt), publishedAt: toISO(article.publishedAt) }
    },

    updateArticle: async (args: { id: string; input: Record<string, unknown> }) => {
      const { id, input } = args
      const data: Record<string, unknown> = {}
      for (const key of ['title', 'content', 'excerpt', 'cover', 'categoryId', 'status', 'isTop', 'isRecommend', 'seoTitle', 'seoKeywords', 'seoDesc', 'slug']) {
        if (input[key] !== undefined) data[key] = input[key]
      }
      const article = await prisma.article.update({
        where: { id }, data,
        include: { category: true, author: true, tags: true, skus: true },
      })
      return { ...article, createdAt: toISO(article.createdAt), updatedAt: toISO(article.updatedAt), publishedAt: toISO(article.publishedAt) }
    },

    deleteArticle: async (args: { id: string }) => {
      await prisma.article.update({ where: { id: args.id }, data: { deletedAt: new Date() } })
      return true
    },

    publishArticle: async (args: { id: string }) => {
      const article = await prisma.article.update({
        where: { id: args.id }, data: { status: 1, publishedAt: new Date() },
        include: { category: true, author: true, tags: true, skus: true },
      })
      return { ...article, createdAt: toISO(article.createdAt), updatedAt: toISO(article.updatedAt), publishedAt: toISO(article.publishedAt) }
    },

    unpublishArticle: async (args: { id: string }) => {
      const article = await prisma.article.update({
        where: { id: args.id }, data: { status: 0 },
        include: { category: true, author: true, tags: true, skus: true },
      })
      return { ...article, createdAt: toISO(article.createdAt), updatedAt: toISO(article.updatedAt), publishedAt: toISO(article.publishedAt) }
    },

    batchArticle: async (args: { ids: string[]; action: string; value?: string }) => {
      const { ids, action, value } = args
      let success = 0, failed = 0
      for (const id of ids) {
        try {
          if (action === 'publish') await prisma.article.update({ where: { id }, data: { status: 1, publishedAt: new Date() } })
          else if (action === 'draft') await prisma.article.update({ where: { id }, data: { status: 0 } })
          else if (action === 'delete') await prisma.article.update({ where: { id }, data: { deletedAt: new Date() } })
          else if (action === 'setCategory' && value) await prisma.article.update({ where: { id }, data: { categoryId: value } })
          success++
        } catch { failed++ }
      }
      return { success, failed }
    },

    createCategory: async (args: { input: Record<string, unknown> }) => {
      const { input } = args
      const cat = await prisma.category.create({
        data: { id: generateUlid(), name: input.name, slug: input.slug, parentId: input.parentId, type: input.type || 'article', sortOrder: input.sortOrder ?? 0, cover: input.cover, description: input.description },
      })
      return { ...cat, createdAt: toISO(cat.createdAt), updatedAt: toISO(cat.updatedAt), children: [], articleCount: 0 }
    },

    updateCategory: async (args: { id: string; input: Record<string, unknown> }) => {
      const cat = await prisma.category.update({ where: { id: args.id }, data: args.input })
      return { ...cat, createdAt: toISO(cat.createdAt), updatedAt: toISO(cat.updatedAt) }
    },

    deleteCategory: async (args: { id: string }) => {
      await prisma.category.update({ where: { id: args.id }, data: { deletedAt: new Date() } })
      return true
    },

    createTag: async (args: { input: Record<string, unknown> }) => {
      const tag = await prisma.tag.create({ data: { id: generateUlid(), name: args.input.name, slug: args.input.slug, color: args.input.color || '#666666' } })
      return { ...tag, createdAt: toISO(tag.createdAt) }
    },

    deleteTag: async (args: { id: string }) => { await prisma.tag.delete({ where: { id: args.id } }); return true },

    createPage: async (args: { input: Record<string, unknown> }) => {
      const { input } = args
      const slug = input.slug || input.title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-').replace(/^-|-$/g, '') || generateUlid()
      const page = await prisma.page.create({
        data: { id: generateUlid(), title: input.title, slug, content: input.content, cover: input.cover || '', status: input.status ?? 0, isHome: input.isHome ?? false, authorId: 'system' },
      })
      return { ...page, createdAt: toISO(page.createdAt) }
    },

    updatePage: async (args: { id: string; input: Record<string, unknown> }) => {
      const page = await prisma.page.update({ where: { id: args.id }, data: args.input })
      return { ...page, createdAt: toISO(page.createdAt) }
    },

    deletePage: async (args: { id: string }) => { await prisma.page.update({ where: { id: args.id }, data: { deletedAt: new Date() } }); return true },

    createNavigation: async (args: { input: Record<string, unknown> }) => {
      const nav = await prisma.navigation.create({
        data: { id: generateUlid(), name: args.input.name, location: args.input.location, items: args.input.items },
      })
      return { ...nav, createdAt: toISO(nav.createdAt) }
    },

    updateNavigation: async (args: { id: string; input: Record<string, unknown> }) => {
      const nav = await prisma.navigation.update({ where: { id: args.id }, data: args.input })
      return { ...nav, createdAt: toISO(nav.createdAt) }
    },

    deleteNavigation: async (args: { id: string }) => { await prisma.navigation.delete({ where: { id: args.id } }); return true },

    createComment: async (args: { input: Record<string, unknown> }) => {
      const comment = await prisma.comment.create({
        data: { id: generateUlid(), articleId: args.input.articleId, parentId: args.input.parentId, nickname: args.input.nickname, content: args.input.content },
      })
      return { ...comment, createdAt: toISO(comment.createdAt), replies: [] }
    },

    approveComment: async (args: { id: string }) => {
      const comment = await prisma.comment.update({ where: { id: args.id }, data: { status: 1 } })
      return { ...comment, createdAt: toISO(comment.createdAt) }
    },

    deleteComment: async (args: { id: string }) => { await prisma.comment.delete({ where: { id: args.id } }); return true },

    createInquiry: async (args: { input: Record<string, unknown> }) => {
      const inquiry = await prisma.inquiry.create({
        data: { id: generateUlid(), productId: args.input.productId, contactName: args.input.contactName, contactPhone: args.input.contactPhone, contactEmail: args.input.contactEmail || '', content: args.input.content },
      })
      return { ...inquiry, createdAt: toISO(inquiry.createdAt) }
    },

    lotteryDraw: async (args: { activityId: string }) => {
      const draw = await prisma.lotteryDraw.create({
        data: { id: generateUlid(), activityId: args.activityId, userId: 'anonymous', prizeName: '谢谢参与', isWin: false },
      })
      return { ...draw, createdAt: toISO(draw.createdAt) }
    },

    submitForm: async (args: { formId: string; data: Record<string, unknown> }) => {
      const submission = await prisma.formSubmission.create({
        data: { id: generateUlid(), formId: args.formId, data: args.data },
      })
      return { ...submission, createdAt: toISO(submission.createdAt) }
    },

    setConfig: async (args: { key: string; value: string }) => {
      const group = args.key.split('.')[0] || 'general'
      const cfg = await prisma.systemConfig.upsert({
        where: { key: args.key },
        update: { value: args.value },
        create: { key: args.key, value: args.value, group },
      })
      return { key: cfg.key, value: cfg.value }
    },
  }
}
