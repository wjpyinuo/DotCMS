/**
 * MeiliSearch 全文搜索服务
 *
 * 功能:
 *   - 文章索引管理（创建/更新/删除）
 *   - 全文搜索（支持高亮、分面、过滤）
 *   - 索引同步（启动时全量同步 + 运行时增量更新）
 *   - 优雅降级（MeiliSearch 不可用时回退 SQL LIKE）
 */
import { logger } from '../utils/logger'

const MEILI_URL = process.env.MEILI_URL || 'http://localhost:7700'
const MEILI_KEY = process.env.MEILI_MASTER_KEY || ''
const ARTICLE_INDEX = 'articles'

// ===== HTTP 客户端 =====

async function meiliFetch(path: string, options: RequestInit = {}): Promise<unknown> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  }
  if (MEILI_KEY) headers['Authorization'] = `Bearer ${MEILI_KEY}`

  const res = await fetch(`${MEILI_URL}${path}`, { ...options, headers })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`MeiliSearch ${options.method || 'GET'} ${path}: ${res.status} ${body}`)
  }
  return res.json()
}

// ===== 索引配置 =====

export async function initSearchIndex(): Promise<void> {
  try {
    // 创建索引（如果不存在）
    const indexes = await meiliFetch('/indexes?limit=100')
    const exists = indexes.results?.some((i: Record<string, unknown>) => i.uid === ARTICLE_INDEX)

    if (!exists) {
      await meiliFetch('/indexes', {
        method: 'POST',
        body: JSON.stringify({ uid: ARTICLE_INDEX, primaryKey: 'id' }),
      })
      logger.info('[Search] 索引已创建: articles')
    }

    // 配置可搜索属性、可过滤属性、排序属性
    await Promise.all([
      meiliFetch(`/indexes/${ARTICLE_INDEX}/settings/searchable-attributes`, {
        method: 'PUT',
        body: JSON.stringify(['title', 'excerpt', 'content', 'seoKeywords']),
      }),
      meiliFetch(`/indexes/${ARTICLE_INDEX}/settings/filterable-attributes`, {
        method: 'PUT',
        body: JSON.stringify(['status', 'categoryId', 'deletedAt', 'isTop', 'isRecommend']),
      }),
      meiliFetch(`/indexes/${ARTICLE_INDEX}/settings/sortable-attributes`, {
        method: 'PUT',
        body: JSON.stringify(['publishedAt', 'viewCount', 'createdAt']),
      }),
      meiliFetch(`/indexes/${ARTICLE_INDEX}/settings/displayed-attributes`, {
        method: 'PUT',
        body: JSON.stringify(['id', 'title', 'slug', 'excerpt', 'cover', 'categoryId', 'status', 'isTop', 'isRecommend', 'viewCount', 'publishedAt', 'createdAt']),
      }),
      // 中文分词支持（MeiliSearch v1.6+ 内置）
      meiliFetch(`/indexes/${ARTICLE_INDEX}/settings/typo-tolerance`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: true }),
      }),
    ])

    logger.info('[Search] MeiliSearch 索引配置完成')
  } catch (err: unknown) {
    logger.error('[Search] 索引初始化失败:', (err as Error).message)
    throw err
  }
}

// ===== 文档操作 =====

export interface SearchableArticle {
  id: string
  title: string
  slug: string
  excerpt: string
  content: string // 截断到前 5000 字符，避免索引过大
  cover: string
  categoryId: string | null
  status: number
  isTop: boolean
  isRecommend: boolean
  viewCount: number
  seoKeywords: string
  publishedAt: string | null
  deletedAt: string | null
  createdAt: string
}

/**
 * 索引单篇文章
 */
export async function indexArticle(article: SearchableArticle): Promise<void> {
  try {
    // 跳过已删除文章
    if (article.deletedAt) {
      await meiliFetch(`/indexes/${ARTICLE_INDEX}/documents/${article.id}`, { method: 'DELETE' })
      return
    }

    await meiliFetch(`/indexes/${ARTICLE_INDEX}/documents`, {
      method: 'POST',
      body: JSON.stringify([{
        ...article,
        content: article.content?.slice(0, 5000) || '',
      }]),
    })
  } catch (err: unknown) {
    logger.warn(`[Search] 索引文章失败 ${article.id}:`, (err as Error).message)
  }
}

/**
 * 批量索引文章（用于初始同步）
 */
export async function bulkIndexArticles(articles: SearchableArticle[]): Promise<void> {
  if (articles.length === 0) return
  try {
    // MeiliSearch 批量接口，每批最多 10000 条
    const BATCH_SIZE = 1000
    for (let i = 0; i < articles.length; i += BATCH_SIZE) {
      const batch = articles.slice(i, i + BATCH_SIZE).map(a => ({
        ...a,
        content: a.content?.slice(0, 5000) || '',
        // 过滤掉已删除
      })).filter(a => !a.deletedAt)

      if (batch.length > 0) {
        await meiliFetch(`/indexes/${ARTICLE_INDEX}/documents`, {
          method: 'POST',
          body: JSON.stringify(batch),
        })
      }
    }
    logger.info(`[Search] 批量索引完成: ${articles.length} 篇文章`)
  } catch (err: unknown) {
    logger.error('[Search] 批量索引失败:', (err as Error).message)
  }
}

/**
 * 删除索引中的文章
 */
export async function removeArticleFromIndex(articleId: string): Promise<void> {
  try {
    await meiliFetch(`/indexes/${ARTICLE_INDEX}/documents/${articleId}`, { method: 'DELETE' })
  } catch (err: unknown) {
    logger.warn(`[Search] 删除索引失败 ${articleId}:`, (err as Error).message)
  }
}

// ===== 搜索 =====

export interface SearchParams {
  q: string
  page?: number
  limit?: number
  categoryId?: string
  sortBy?: string // "publishedAt:desc", "viewCount:desc"
}

export interface SearchResult {
  hits: Array<{
    id: string
    title: string
    slug: string
    excerpt: string
    cover: string
    categoryId: string | null
    isTop: boolean
    isRecommend: boolean
    viewCount: number
    publishedAt: string | null
    _formatted?: { title?: string; excerpt?: string; content?: string }
  }>
  totalHits: number
  totalPages: number
  currentPage: number
  processingTimeMs: number
}

/**
 * 全文搜索文章
 */
export async function searchArticles(params: SearchParams): Promise<SearchResult> {
  const { q, page = 1, limit = 20, categoryId, sortBy } = params

  const filter: string[] = ['status = 1', 'deletedAt IS NULL']
  if (categoryId) filter.push(`categoryId = ${categoryId}`)

  const body: Record<string, unknown> = {
    q,
    filter,
    attributesToHighlight: ['title', 'excerpt', 'content'],
    highlightPreTag: '<mark>',
    highlightPostTag: '</mark>',
    attributesToCrop: ['content'],
    cropLength: 200,
    limit: Math.min(limit, 100),
    offset: (page - 1) * limit,
  }

  if (sortBy) {
    body.sort = [sortBy]
  }

  const result = await meiliFetch(`/indexes/${ARTICLE_INDEX}/search`, {
    method: 'POST',
    body: JSON.stringify(body),
  })

  return {
    hits: result.hits || [],
    totalHits: result.estimatedTotalHits || 0,
    totalPages: Math.ceil((result.estimatedTotalHits || 0) / limit),
    currentPage: page,
    processingTimeMs: result.processingTimeMs || 0,
  }
}

// ===== 索引同步 =====

/**
 * 全量同步（启动时调用）
 */
export async function fullSyncArticles(): Promise<number> {
  try {
    const { prisma } = await import('@dotcms/db')
    const articles = await prisma.article.findMany({
      where: { deletedAt: null },
      select: {
        id: true, title: true, slug: true, excerpt: true, content: true,
        cover: true, categoryId: true, status: true, isTop: true,
        isRecommend: true, viewCount: true, seoKeywords: true,
        publishedAt: true, deletedAt: true, createdAt: true,
      },
    })

    const docs: SearchableArticle[] = articles.map(a => ({
      ...a,
      content: a.content || '',
      cover: a.cover || '',
      excerpt: a.excerpt || '',
      seoKeywords: a.seoKeywords || '',
      categoryId: a.categoryId,
      publishedAt: a.publishedAt ? a.publishedAt.toISOString() : null,
      deletedAt: a.deletedAt ? a.deletedAt.toISOString() : null,
      createdAt: a.createdAt.toISOString(),
    }))

    await bulkIndexArticles(docs)
    return docs.length
  } catch (err: unknown) {
    logger.error('[Search] 全量同步失败:', (err as Error).message)
    return 0
  }
}

// ===== 健康检查 =====

export async function isSearchHealthy(): Promise<boolean> {
  try {
    const res = await meiliFetch('/health')
    return res.status === 'available'
  } catch {
    return false
  }
}
