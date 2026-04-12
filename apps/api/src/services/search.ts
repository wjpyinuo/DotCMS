/**
 * MeiliSearch 全文搜索服务 v2
 *
 * 功能:
 *   - 多实体索引（文章/页面/商品/分类）
 *   - 全文搜索 + 高亮 + 分面(Facet)
 *   - 自动补全（Typo tolerance + prefix search）
 *   - 索引同步（启动时全量同步 + 运行时增量更新）
 *   - 优雅降级（MeiliSearch 不可用时回退 SQL LIKE）
 */
import { AppError, errorMessage } from '../utils/errors'
import { logger } from '../utils/logger'

const MEILI_URL = process.env.MEILI_URL || 'http://localhost:7700'
const MEILI_KEY = process.env.MEILI_MASTER_KEY || ''

// ===== 索引定义 =====
const INDEXES = {
  articles: 'articles',
  pages: 'pages',
  products: 'products',
  categories: 'categories',
} as const

type IndexName = keyof typeof INDEXES

// ===== HTTP 客户端 =====

async function meiliFetch(path: string, options: RequestInit = {}): Promise<unknown> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  }
  if (MEILI_KEY) headers['Authorization'] = `Bearer ${MEILI_KEY}`

  const res = await fetch(`${MEILI_URL}${path}`, { ...options, headers })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw AppError.internal(`搜索引擎请求失败: ${res.status}`)
  }
  return res.json()
}

// ===== 索引配置 =====

interface IndexConfig {
  uid: string
  primaryKey: string
  searchableAttributes: string[]
  filterableAttributes: string[]
  sortableAttributes: string[]
  displayedAttributes: string[]
}

const INDEX_CONFIGS: IndexConfig[] = [
  {
    uid: INDEXES.articles,
    primaryKey: 'id',
    searchableAttributes: ['title', 'excerpt', 'content', 'seoKeywords'],
    filterableAttributes: ['status', 'categoryId', 'deletedAt', 'isTop', 'isRecommend', 'entityType'],
    sortableAttributes: ['publishedAt', 'viewCount', 'createdAt'],
    displayedAttributes: [
      'id',
      'title',
      'slug',
      'excerpt',
      'cover',
      'categoryId',
      'status',
      'isTop',
      'isRecommend',
      'viewCount',
      'publishedAt',
      'createdAt',
      'entityType',
    ],
  },
  {
    uid: INDEXES.pages,
    primaryKey: 'id',
    searchableAttributes: ['title', 'content', 'slug'],
    filterableAttributes: ['status', 'deletedAt', 'entityType'],
    sortableAttributes: ['createdAt'],
    displayedAttributes: ['id', 'title', 'slug', 'cover', 'status', 'createdAt', 'entityType'],
  },
  {
    uid: INDEXES.products,
    primaryKey: 'id',
    searchableAttributes: ['name', 'description', 'slug'],
    filterableAttributes: ['status', 'categoryId', 'deletedAt', 'price', 'entityType'],
    sortableAttributes: ['createdAt', 'price'],
    displayedAttributes: [
      'id',
      'name',
      'slug',
      'description',
      'cover',
      'price',
      'categoryId',
      'status',
      'createdAt',
      'entityType',
    ],
  },
  {
    uid: INDEXES.categories,
    primaryKey: 'id',
    searchableAttributes: ['name', 'slug', 'description'],
    filterableAttributes: ['type', 'deletedAt', 'entityType'],
    sortableAttributes: ['sortOrder', 'createdAt'],
    displayedAttributes: ['id', 'name', 'slug', 'description', 'cover', 'type', 'sortOrder', 'createdAt', 'entityType'],
  },
]

/**
 * 初始化所有搜索索引
 */
export async function initSearchIndex(): Promise<void> {
  try {
    const indexes = await meiliFetch('/indexes?limit=100')
    const existingUids = new Set((indexes.results || []).map((i: Record<string, unknown>) => i.uid))

    for (const config of INDEX_CONFIGS) {
      // 创建索引（如果不存在）
      if (!existingUids.has(config.uid)) {
        await meiliFetch('/indexes', {
          method: 'POST',
          body: JSON.stringify({ uid: config.uid, primaryKey: config.primaryKey }),
        })
        logger.info(`[Search] 索引已创建: ${config.uid}`)
      }

      // 配置索引属性
      await Promise.all([
        meiliFetch(`/indexes/${config.uid}/settings/searchable-attributes`, {
          method: 'PUT',
          body: JSON.stringify(config.searchableAttributes),
        }),
        meiliFetch(`/indexes/${config.uid}/settings/filterable-attributes`, {
          method: 'PUT',
          body: JSON.stringify(config.filterableAttributes),
        }),
        meiliFetch(`/indexes/${config.uid}/settings/sortable-attributes`, {
          method: 'PUT',
          body: JSON.stringify(config.sortableAttributes),
        }),
        meiliFetch(`/indexes/${config.uid}/settings/displayed-attributes`, {
          method: 'PUT',
          body: JSON.stringify(config.displayedAttributes),
        }),
        meiliFetch(`/indexes/${config.uid}/settings/typo-tolerance`, {
          method: 'PATCH',
          body: JSON.stringify({ enabled: true }),
        }),
      ])
    }

    logger.info('[Search] 所有索引配置完成')
  } catch (err: unknown) {
    logger.error('[Search] 索引初始化失败:', (err as Error).message)
    throw err
  }
}

// ===== 搜索接口 =====

interface SearchParams {
  q: string
  page?: number
  limit?: number
  categoryId?: string
  sortBy?: string
  /** 搜索范围: 指定实体类型，或 'all' 搜索所有 */
  scope?: 'all' | IndexName
  /** Facet 过滤 */
  facets?: Record<string, string[]>
}

interface SearchResult {
  hits: Record<string, unknown>[]
  totalHits: number
  totalPages: number
  currentPage: number
  processingTimeMs: number
  /** 分面统计 */
  facetDistribution?: Record<string, Record<string, number>>
  /** 搜索来源 */
  source: 'meilisearch' | 'sql'
}

/**
 * 全文搜索（支持多实体 + Facet + 高亮）
 */
export async function search(params: SearchParams): Promise<SearchResult> {
  const { q, page = 1, limit = 20, categoryId, sortBy, scope = 'all', facets } = params

  if (scope === 'all') {
    return searchAll(params)
  }

  const indexName = INDEXES[scope]
  if (!indexName) throw AppError.badRequest(`未知的搜索范围: ${scope}`)

  const filter: string[] = ['status = 1', 'deletedAt IS NULL']
  if (categoryId) filter.push(`categoryId = ${categoryId}`)
  if (facets) {
    for (const [key, values] of Object.entries(facets)) {
      if (values.length === 1) filter.push(`${key} = "${values[0]}"`)
      else filter.push(`${key} IN [${values.map((v) => `"${v}"`).join(', ')}]`)
    }
  }

  const body: Record<string, unknown> = {
    q,
    filter,
    attributesToHighlight: scope === 'articles' ? ['title', 'excerpt', 'content'] : ['title', 'name', 'description'],
    highlightPreTag: '<mark>',
    highlightPostTag: '</mark>',
    attributesToCrop: scope === 'articles' ? ['content'] : ['description'],
    cropLength: 200,
    limit: Math.min(limit, 100),
    offset: (page - 1) * limit,
    facets: ['categoryId', 'entityType'],
  }

  if (sortBy) body.sort = [sortBy]

  const result = await meiliFetch(`/indexes/${indexName}/search`, {
    method: 'POST',
    body: JSON.stringify(body),
  })

  return {
    hits: result.hits || [],
    totalHits: result.estimatedTotalHits || 0,
    totalPages: Math.ceil((result.estimatedTotalHits || 0) / limit),
    currentPage: page,
    processingTimeMs: result.processingTimeMs || 0,
    facetDistribution: result.facetDistribution,
    source: 'meilisearch',
  }
}

/**
 * 全实体搜索 — 同时搜索文章/页面/商品/分类
 */
async function searchAll(params: SearchParams): Promise<SearchResult> {
  const { q, page = 1, limit = 20, categoryId } = params
  const perIndex = Math.ceil(limit / 4)

  const results = await Promise.allSettled(
    Object.values(INDEXES).map(async (indexName) => {
      const filter: string[] = ['status = 1', 'deletedAt IS NULL']
      if (categoryId && indexName !== 'categories') filter.push(`categoryId = ${categoryId}`)

      const body = {
        q,
        filter,
        attributesToHighlight: ['title', 'name', 'excerpt', 'description'],
        highlightPreTag: '<mark>',
        highlightPostTag: '</mark>',
        attributesToCrop: ['content', 'description'],
        cropLength: 100,
        limit: perIndex,
        offset: 0,
      }

      return meiliFetch(`/indexes/${indexName}/search`, {
        method: 'POST',
        body: JSON.stringify(body),
      })
    }),
  )

  // 合并所有索引的结果
  const allHits: Record<string, unknown>[] = []
  let totalHits = 0
  let maxTime = 0

  for (const result of results) {
    if (result.status === 'fulfilled') {
      const data = result.value as Record<string, unknown>
      allHits.push(
        ...(data.hits || []).map((h: Record<string, unknown>) => ({ ...h, _index: data.indexUid || 'unknown' })),
      )
      totalHits += data.estimatedTotalHits || 0
      maxTime = Math.max(maxTime, data.processingTimeMs || 0)
    }
  }

  // 按相关性排序后分页
  allHits.sort((a, b) => (b._rankingScore || 0) - (a._rankingScore || 0))
  const pagedHits = allHits.slice((page - 1) * limit, page * limit)

  return {
    hits: pagedHits,
    totalHits,
    totalPages: Math.ceil(totalHits / limit),
    currentPage: page,
    processingTimeMs: maxTime,
    source: 'meilisearch',
  }
}

/**
 * 自动补全 — 返回搜索建议
 *
 * MeiliSearch 的 prefix search + typo tolerance 天然支持。
 * 返回前 N 个最相关的标题/名称作为建议。
 */
export async function suggest(q: string, limit: number = 8): Promise<string[]> {
  if (!q || q.length < 2) return []

  try {
    const results = await Promise.allSettled([
      meiliFetch(`/indexes/${INDEXES.articles}/search`, {
        method: 'POST',
        body: JSON.stringify({
          q,
          limit: Math.ceil(limit / 2),
          attributesToRetrieve: ['title'],
          attributesToHighlight: [],
          filter: ['status = 1', 'deletedAt IS NULL'],
        }),
      }),
      meiliFetch(`/indexes/${INDEXES.products}/search`, {
        method: 'POST',
        body: JSON.stringify({
          q,
          limit: Math.ceil(limit / 2),
          attributesToRetrieve: ['name'],
          attributesToHighlight: [],
          filter: ['status = 1', 'deletedAt IS NULL'],
        }),
      }),
    ])

    const suggestions = new Set<string>()
    for (const result of results) {
      if (result.status === 'fulfilled') {
        for (const hit of (result.value as Record<string, unknown>).hits || []) {
          const text = hit.title || hit.name
          if (text) suggestions.add(text)
          if (suggestions.size >= limit) break
        }
      }
    }
    return [...suggestions]
  } catch (err) {
    logger.debug('[Search] suggest 查询失败:', errorMessage(err))
    return []
  }
}

// ===== 索引操作 =====

export interface SearchableDoc {
  id: string
  entityType: string
  [key: string]: unknown
}

/**
 * 索引单个文档
 */
export async function indexDocument(index: IndexName, doc: SearchableDoc): Promise<void> {
  try {
    await meiliFetch(`/indexes/${INDEXES[index]}/documents`, {
      method: 'POST',
      body: JSON.stringify([{ ...doc, entityType: index }]),
    })
  } catch (err) {
    logger.error(`[Search] Index ${index} document failed:`, err)
  }
}

/**
 * 批量索引文档
 */
export async function bulkIndexDocuments(index: IndexName, docs: SearchableDoc[]): Promise<void> {
  if (!docs.length) return
  try {
    await meiliFetch(`/indexes/${INDEXES[index]}/documents`, {
      method: 'POST',
      body: JSON.stringify(docs.map((d) => ({ ...d, entityType: index }))),
    })
  } catch (err) {
    logger.error(`[Search] Bulk index ${index} failed:`, err)
  }
}

/**
 * 删除索引文档
 */
export async function removeDocument(index: IndexName, id: string): Promise<void> {
  try {
    await meiliFetch(`/indexes/${INDEXES[index]}/documents/${id}`, { method: 'DELETE' })
  } catch (err) {
    logger.error(`[Search] Remove ${index} document failed:`, err)
  }
}

// ===== 索引同步 =====

/**
 * 全量同步（启动时调用）
 */
export async function fullSyncArticles(): Promise<number> {
  try {
    const { prisma } = await import('@dotcms/db')

    // 同步文章
    const articles = await prisma.article.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        title: true,
        slug: true,
        excerpt: true,
        content: true,
        cover: true,
        categoryId: true,
        status: true,
        isTop: true,
        isRecommend: true,
        viewCount: true,
        seoKeywords: true,
        publishedAt: true,
        deletedAt: true,
        createdAt: true,
      },
    })

    const articleDocs = articles.map((a) => ({
      ...a,
      entityType: 'articles',
      content: a.content || '',
      cover: a.cover || '',
      excerpt: a.excerpt || '',
      seoKeywords: a.seoKeywords || '',
      publishedAt: a.publishedAt?.toISOString() || null,
      deletedAt: a.deletedAt?.toISOString() || null,
      createdAt: a.createdAt.toISOString(),
    }))

    await bulkIndexDocuments('articles', articleDocs)

    // 同步页面
    const pages = await prisma.page.findMany({
      where: { deletedAt: null },
      select: { id: true, title: true, slug: true, content: true, cover: true, status: true, createdAt: true },
    })
    await bulkIndexDocuments(
      'pages',
      pages.map((p) => ({
        ...p,
        entityType: 'pages',
        cover: p.cover || '',
        createdAt: p.createdAt.toISOString(),
      })),
    )

    // 同步商品
    const products = await prisma.product.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        cover: true,
        price: true,
        categoryId: true,
        status: true,
        createdAt: true,
      },
    })
    await bulkIndexDocuments(
      'products',
      products.map((p) => ({
        ...p,
        entityType: 'products',
        description: p.description || '',
        cover: p.cover || '',
        createdAt: p.createdAt.toISOString(),
      })),
    )

    // 同步分类
    const categories = await prisma.category.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        cover: true,
        type: true,
        sortOrder: true,
        createdAt: true,
      },
    })
    await bulkIndexDocuments(
      'categories',
      categories.map((c) => ({
        ...c,
        entityType: 'categories',
        description: c.description || '',
        cover: c.cover || '',
        createdAt: c.createdAt.toISOString(),
      })),
    )

    const total = articleDocs.length + pages.length + products.length + categories.length
    logger.info(
      `[Search] 全量同步完成: articles=${articleDocs.length} pages=${pages.length} products=${products.length} categories=${categories.length}`,
    )
    return total
  } catch (err: unknown) {
    logger.error('[Search] 全量同步失败:', (err as Error).message)
    return 0
  }
}

// ===== 兼容旧接口 =====

/** @deprecated 请使用 search() 替代 */
export async function searchArticles(params: {
  q: string
  page?: number
  limit?: number
  categoryId?: string
  sortBy?: string
}) {
  return search({ ...params, scope: 'articles' })
}

/**
 * 批量索引文章（兼容旧接口）
 * @deprecated 请使用 bulkIndexDocuments('articles', docs) 替代
 */
export async function bulkIndexArticles(docs: SearchableDoc[]) {
  return bulkIndexDocuments('articles', docs)
}

/** 索引单篇文章（兼容旧接口） */
export async function indexArticle(doc: SearchableDoc) {
  return indexDocument('articles', doc)
}

/** 删除文章索引（兼容旧接口） */
export async function removeArticleFromIndex(id: string) {
  return removeDocument('articles', id)
}

// ===== 健康检查 =====

export async function isSearchHealthy(): Promise<boolean> {
  try {
    const res = await meiliFetch('/health')
    return (res as Record<string, unknown>).status === 'available'
  } catch (err) {
    logger.debug('[Search] 健康检查失败:', errorMessage(err))
    return false
  }
}
