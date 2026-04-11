/**
 * GraphQL DataLoaders — 批量加载，解决 N+1 查询问题
 *
 * 每个 DataLoader 将同一批次中的多个 ID 合并为一次数据库查询，
 * 然后按原始顺序返回结果。
 */
import DataLoader from 'dataloader'
import { prisma } from '../utils/prisma-client'

// ========== Category DataLoader ==========
export const categoryLoader = new DataLoader<string, { id: string; name: string; slug: string } | null>(
  async (ids) => {
    const categories = await prisma.category.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, name: true, slug: true },
    })
    const map = new Map(categories.map((c) => [c.id, c]))
    return ids.map((id) => map.get(id) ?? null)
  },
  { cache: true },
)

// ========== Author DataLoader ==========
export const authorLoader = new DataLoader<string, { id: string; nickname: string; avatar: string } | null>(
  async (ids) => {
    const users = await prisma.user.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, nickname: true, avatar: true },
    })
    const map = new Map(users.map((u) => [u.id, u]))
    return ids.map((id) => map.get(id) ?? null)
  },
  { cache: true },
)

// ========== Tags DataLoader (article → tags) ==========
export const articleTagsLoader = new DataLoader<string, { id: string; name: string; slug: string; color: string }[]>(
  async (articleIds) => {
    const articles = await prisma.article.findMany({
      where: { id: { in: [...articleIds] } },
      select: {
        id: true,
        tags: { select: { id: true, name: true, slug: true, color: true } },
      },
    })
    const map = new Map(articles.map((a) => [a.id, a.tags]))
    return articleIds.map((id) => map.get(id) ?? [])
  },
  { cache: true },
)

// ========== SKUs DataLoader (article → skus) ==========
export const articleSkusLoader = new DataLoader<
  string,
  { id: string; name: string; price: number; stock: number; isActive: boolean }[]
>(
  async (articleIds) => {
    const articles = await prisma.article.findMany({
      where: { id: { in: [...articleIds] } },
      select: {
        id: true,
        skus: {
          where: { isActive: true },
          select: { id: true, name: true, price: true, stock: true, isActive: true },
        },
      },
    })
    const map = new Map(articles.map((a) => [a.id, a.skus]))
    return articleIds.map((id) => map.get(id) ?? [])
  },
  { cache: true },
)

// ========== Category Children DataLoader ==========
export const categoryChildrenLoader = new DataLoader<
  string,
  { id: string; name: string; slug: string; parentId: string | null; sortOrder: number; createdAt: Date }[]
>(
  async (parentIds) => {
    const children = await prisma.category.findMany({
      where: { parentId: { in: [...parentIds] } },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    })
    const grouped = new Map<string, typeof children>()
    for (const child of children) {
      const key = child.parentId ?? ''
      if (!grouped.has(key)) grouped.set(key, [])
      grouped.get(key)!.push(child)
    }
    return parentIds.map((id) => grouped.get(id) ?? [])
  },
  { cache: true },
)

// ========== Article Count by Category DataLoader ==========
export const categoryArticleCountLoader = new DataLoader<string, number>(
  async (categoryIds) => {
    const counts = await prisma.article.groupBy({
      by: ['categoryId'],
      where: { deletedAt: null, status: 1, categoryId: { in: [...categoryIds] } },
      _count: { id: true },
    })
    const map = new Map(counts.map((c) => [c.categoryId, c._count.id]))
    return categoryIds.map((id) => map.get(id) ?? 0)
  },
  { cache: true },
)

// ========== Product Category DataLoader ==========
export const productCategoryLoader = new DataLoader<string, { id: string; name: string; slug: string } | null>(
  async (ids) => {
    const categories = await prisma.category.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, name: true, slug: true },
    })
    const map = new Map(categories.map((c) => [c.id, c]))
    return ids.map((id) => map.get(id) ?? null)
  },
  { cache: true },
)

// ========== Product SKUs DataLoader ==========
export const productSkusLoader = new DataLoader<
  string,
  { id: string; name: string; price: number; stock: number; isActive: boolean }[]
>(
  async (productIds) => {
    const products = await prisma.product.findMany({
      where: { id: { in: [...productIds] } },
      select: {
        id: true,
        skus: {
          where: { isActive: true },
          select: { id: true, name: true, price: true, stock: true, isActive: true },
        },
      },
    })
    const map = new Map(products.map((p) => [p.id, p.skus]))
    return productIds.map((id) => map.get(id) ?? [])
  },
  { cache: true },
)

/**
 * 创建每个请求的 DataLoader 实例（避免跨请求缓存污染）
 *
 * 每个 HTTP 请求应调用一次 createLoaders()，
 * 确保 DataLoader 缓存不会在请求间泄漏。
 */
export function createLoaders() {
  return {
    // 通用
    category: new DataLoader<string, { id: string; name: string; slug: string } | null>(async (ids) => {
      const rows = await prisma.category.findMany({
        where: { id: { in: [...ids] } },
        select: { id: true, name: true, slug: true },
      })
      const map = new Map(rows.map((r) => [r.id, r]))
      return ids.map((id) => map.get(id) ?? null)
    }),
    author: new DataLoader<string, { id: string; nickname: string; avatar: string } | null>(async (ids) => {
      const rows = await prisma.user.findMany({
        where: { id: { in: [...ids] } },
        select: { id: true, nickname: true, avatar: true },
      })
      const map = new Map(rows.map((r) => [r.id, r]))
      return ids.map((id) => map.get(id) ?? null)
    }),
    // 文章关联 (别名)
    articleCategory: new DataLoader<string, { id: string; name: string; slug: string } | null>(async (ids) => {
      const rows = await prisma.category.findMany({
        where: { id: { in: [...ids] } },
        select: { id: true, name: true, slug: true },
      })
      const map = new Map(rows.map((r) => [r.id, r]))
      return ids.map((id) => map.get(id) ?? null)
    }),
    articleAuthor: new DataLoader<string, { id: string; nickname: string; avatar: string } | null>(async (ids) => {
      const rows = await prisma.user.findMany({
        where: { id: { in: [...ids] } },
        select: { id: true, nickname: true, avatar: true },
      })
      const map = new Map(rows.map((r) => [r.id, r]))
      return ids.map((id) => map.get(id) ?? null)
    }),
    articleTags: articleTagsLoader,
    articleSkus: articleSkusLoader,
    categoryChildren: categoryChildrenLoader,
    categoryArticleCount: categoryArticleCountLoader,
    productCategory: productCategoryLoader,
    productSkus: productSkusLoader,

    // ---- 新增: 评论回复 DataLoader ----
    commentReplies: new DataLoader<string, { id: string; nickname: string; content: string; status: number; createdAt: Date }[]>(
      async (parentIds) => {
        const replies = await prisma.comment.findMany({
          where: { parentId: { in: [...parentIds] }, status: 1 },
          orderBy: { createdAt: 'asc' },
        })
        const grouped = new Map<string, typeof replies>()
        for (const reply of replies) {
          const key = reply.parentId ?? ''
          if (!grouped.has(key)) grouped.set(key, [])
          grouped.get(key)!.push(reply)
        }
        return parentIds.map((id) => grouped.get(id) ?? [])
      },
      { cache: true },
    ),

    // ---- 新增: 客服消息 DataLoader ----
    sessionMessages: new DataLoader<string, { id: string; sender: string; content: string; createdAt: Date }[]>(
      async (sessionIds) => {
        const messages = await prisma.customerServiceMessage.findMany({
          where: { sessionId: { in: [...sessionIds] } },
          orderBy: { createdAt: 'asc' },
        })
        const grouped = new Map<string, typeof messages>()
        for (const msg of messages) {
          if (!grouped.has(msg.sessionId)) grouped.set(msg.sessionId, [])
          grouped.get(msg.sessionId)!.push(msg)
        }
        return sessionIds.map((id) => grouped.get(id) ?? [])
      },
      { cache: true },
    ),

    // ---- 新增: 文章作者批量加载 (带完整信息) ----
    articleFullAuthor: new DataLoader<string, { id: string; nickname: string; avatar: string; username: string } | null>(
      async (ids) => {
        const users = await prisma.user.findMany({
          where: { id: { in: [...ids] } },
          select: { id: true, nickname: true, avatar: true, username: true },
        })
        const map = new Map(users.map((u) => [u.id, u]))
        return ids.map((id) => map.get(id) ?? null)
      },
      { cache: true },
    ),
  }
}

export type Loaders = ReturnType<typeof createLoaders>
