/**
 * 统一缓存失效服务
 *
 * 所有内容变更操作通过此服务触发缓存清除，确保 Redis 缓存 + CDN 缓存 + HTTP 缓存一致。
 *
 * 使用方式：
 *   import { invalidateCache } from './services/cache-invalidation'
 *   // 文章更新后
 *   await invalidateCache('Article', 'update', articleId)
 *   // 分类删除后
 *   await invalidateCache('Category', 'delete', categoryId)
 */
import { getCache } from './cache'
import { purgeByTags, ENTITY_CACHE_TAGS } from './cdn-purge'
import { logger } from '../utils/logger'

/** 实体类型 */
type EntityType =
  | 'Article'
  | 'Category'
  | 'Page'
  | 'Tag'
  | 'ProductSku'
  | 'Media'
  | 'Navigation'
  | 'Form'
  | 'Link'
  | 'User'
  | 'SystemConfig'

/** 操作类型 */
type ActionType = 'create' | 'update' | 'delete'

/**
 * 实体 → 缓存 key 前缀映射
 */
const ENTITY_CACHE_PREFIXES: Record<EntityType, string[]> = {
  Article: ['article:', 'articles:', 'sitemap', 'rss:', 'search:'],
  Category: ['category:', 'categories:', 'sitemap'],
  Page: ['page:', 'pages:', 'sitemap'],
  Tag: ['tag:', 'tags:'],
  ProductSku: ['product:', 'products:'],
  Media: ['media:'],
  Navigation: ['navigation:', 'navigations:'],
  Form: ['form:', 'forms:'],
  Link: ['link:', 'links:'],
  User: ['user:', 'users:'],
  SystemConfig: ['config:'],
}

/**
 * 实体 → CDN Cache-Tag 映射
 * 如果 cdn-purge.ts 中已有定义则复用，否则补充
 */
const ENTITY_TO_CDN_TAGS: Record<EntityType, string[]> = {
  Article: ENTITY_CACHE_TAGS['Article'] || ['articles'],
  Category: ENTITY_CACHE_TAGS['Category'] || ['categories'],
  Page: ENTITY_CACHE_TAGS['Page'] || ['pages'],
  Tag: ENTITY_CACHE_TAGS['Tag'] || ['tags'],
  ProductSku: ENTITY_CACHE_TAGS['ProductSku'] || ['products'],
  Media: ENTITY_CACHE_TAGS['Media'] || ['media'],
  Navigation: ENTITY_CACHE_TAGS['Navigation'] || ['navigations'],
  Form: ENTITY_CACHE_TAGS['Form'] || ['forms'],
  Link: ENTITY_CACHE_TAGS['Link'] || ['links'],
  User: ENTITY_CACHE_TAGS['User'] || ['users'],
  SystemConfig: ENTITY_CACHE_TAGS['SystemConfig'] || ['config'],
}

/**
 * 统一缓存失效入口
 *
 * @param entity - 实体类型
 * @param action - 操作类型
 * @param entityId - 实体 ID（可选，用于精确删除特定缓存）
 */
export async function invalidateCache(entity: EntityType, action: ActionType, entityId?: string): Promise<void> {
  const cache = getCache()
  const prefixes = ENTITY_CACHE_PREFIXES[entity]
  const cdnTags = ENTITY_TO_CDN_TAGS[entity]

  // 1. 精确删除实体缓存
  if (entityId) {
    for (const prefix of prefixes) {
      await cache.delete(`${prefix}${entityId}`).catch(() => {})
    }
  }

  // 2. 删除列表/聚合缓存（create/delete 时列表会变）
  if (action === 'create' || action === 'delete') {
    for (const prefix of prefixes) {
      if (prefix.endsWith(':')) {
        // 删除该前缀下的所有 key（如 articles:*）
        const keys = await cache.keys(`${prefix}*`).catch(() => [] as string[])
        for (const key of keys) {
          await cache.delete(key).catch(() => {})
        }
      }
    }
  }

  // 3. 始终清除的全局缓存
  for (const key of prefixes) {
    if (!key.endsWith(':')) {
      await cache.delete(key).catch(() => {})
    }
  }

  // 4. CDN 缓存清除
  if (cdnTags.length > 0) {
    await purgeByTags(cdnTags).catch((err) => {
      logger.warn(`[CacheInvalidation] CDN purge failed for ${entity}: ${err.message}`)
    })
  }

  logger.debug(`[CacheInvalidation] ${entity}.${action}${entityId ? `(${entityId})` : ''} — cleared`)
}
