/**
 * CDN 缓存管理服务
 *
 * 功能：
 *   - 按标签（Cache-Tag）批量清除 CDN 缓存
 *   - 按 URL 精确清除
 *   - 与内容变更事件联动（自动 purge）
 *   - 支持 Cloudflare / Fastly / 自定义 API 三种后端
 *
 * 使用方式：
 *   import { purgeByTags, purgeByUrls } from './services/cdn-purge'
 *   // 文章更新时
 *   await purgeByTags(['articles'])
 *   // 分类变更时
 *   await purgeByTags(['categories', 'articles']) // 文章页可能显示分类名
 */
import { AppError } from '../../utils/errors'
import { logger } from '../utils/logger'

/** CDN 提供商类型 */
type CdnProvider = 'cloudflare' | 'fastly' | 'custom' | 'none'

/** CDN 配置 */
interface CdnConfig {
  provider: CdnProvider
  /** Cloudflare Zone ID */
  zoneId?: string
  /** Cloudflare API Token */
  apiToken?: string
  /** Fastly Service ID */
  serviceId?: string
  /** Fastly API Key */
  apiKey?: string
  /** 自定义 Purge API URL */
  purgeUrl?: string
  /** 自定义 API Auth Header */
  purgeAuth?: string
}

/** 从环境变量加载 CDN 配置 */
function loadCdnConfig(): CdnConfig {
  const provider = (process.env.CDN_PROVIDER || 'none') as CdnProvider
  return {
    provider,
    zoneId: process.env.CDN_ZONE_ID,
    apiToken: process.env.CDN_API_TOKEN,
    serviceId: process.env.CDN_SERVICE_ID,
    apiKey: process.env.CDN_API_KEY,
    purgeUrl: process.env.CDN_PURGE_URL,
    purgeAuth: process.env.CDN_PURGE_AUTH,
  }
}

const config = loadCdnConfig()

/**
 * 按标签清除 CDN 缓存
 *
 * 对应 Cache-Tag / Surrogate-Key 头中设置的标签。
 * 当文章/分类/标签等内容变更时，调用此函数清除对应缓存。
 *
 * @param tags - 缓存标签数组，如 ['articles', 'categories']
 */
export async function purgeByTags(tags: string[]): Promise<void> {
  if (!tags.length || config.provider === 'none') return

  logger.info(`[CDN] Purge by tags: ${tags.join(', ')}`)

  try {
    switch (config.provider) {
      case 'cloudflare':
        await purgeCloudflareByTags(tags)
        break
      case 'fastly':
        await purgeFastlyByTags(tags)
        break
      case 'custom':
        await purgeCustomByTags(tags)
        break
    }
  } catch (err) {
    logger.error(`[CDN] Purge failed for tags [${tags.join(', ')}]:`, err)
    // 不抛出错误 —— CDN purge 失败不应阻断业务操作
  }
}

/**
 * 按 URL 精确清除 CDN 缓存
 *
 * @param urls - 完整 URL 数组，如 ['https://example.com/api/v1/articles/123']
 */
export async function purgeByUrls(urls: string[]): Promise<void> {
  if (!urls.length || config.provider === 'none') return

  logger.info(`[CDN] Purge by URLs: ${urls.length} items`)

  try {
    switch (config.provider) {
      case 'cloudflare':
        await purgeCloudflareByUrls(urls)
        break
      case 'fastly':
        await purgeFastlyByUrls(urls)
        break
      case 'custom':
        await purgeCustomByUrls(urls)
        break
    }
  } catch (err) {
    logger.error(`[CDN] Purge failed for ${urls.length} URLs:`, err)
  }
}

/**
 * 清除所有 CDN 缓存（危险操作，需谨慎使用）
 */
export async function purgeAll(): Promise<void> {
  if (config.provider === 'none') return

  logger.warn('[CDN] Purge ALL — this will invalidate entire CDN cache')

  try {
    switch (config.provider) {
      case 'cloudflare':
        await fetch(`https://api.cloudflare.com/client/v4/zones/${config.zoneId}/purge_cache`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${config.apiToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ purge_everything: true }),
        })
        break
      case 'fastly':
        await fetch(`https://api.fastly.com/service/${config.serviceId}/purge_all`, {
          method: 'POST',
          headers: { 'Fastly-Key': config.apiToken!, Accept: 'application/json' },
        })
        break
    }
    logger.info('[CDN] Purge ALL completed')
  } catch (err) {
    logger.error('[CDN] Purge ALL failed:', err)
  }
}

// ========== Cloudflare ==========

async function purgeCloudflareByTags(tags: string[]): Promise<void> {
  const res = await fetch(`https://api.cloudflare.com/client/v4/zones/${config.zoneId}/purge_cache`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.apiToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ tags }),
  })
  const data = (await res.json()) as Record<string, unknown>
  if (!data.success) {
    throw AppError.internal('Cloudflare CDN 缓存清除失败')
  }
}

async function purgeCloudflareByUrls(urls: string[]): Promise<void> {
  const res = await fetch(`https://api.cloudflare.com/client/v4/zones/${config.zoneId}/purge_cache`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.apiToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ files: urls }),
  })
  const data = (await res.json()) as Record<string, unknown>
  if (!data.success) {
    throw AppError.internal('Cloudflare CDN 缓存清除失败')
  }
}

// ========== Fastly ==========

async function purgeFastlyByTags(tags: string[]): Promise<void> {
  for (const tag of tags) {
    await fetch(`https://api.fastly.com/service/${config.serviceId}/purge/${tag}`, {
      method: 'POST',
      headers: { 'Fastly-Key': config.apiToken!, Accept: 'application/json' },
    })
  }
}

async function purgeFastlyByUrls(urls: string[]): Promise<void> {
  for (const url of urls) {
    await fetch(url, { method: 'PURGE' })
  }
}

// ========== Custom API ==========

async function purgeCustomByTags(tags: string[]): Promise<void> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (config.purgeAuth) headers['Authorization'] = config.purgeAuth

  await fetch(config.purgeUrl!, {
    method: 'POST',
    headers,
    body: JSON.stringify({ type: 'tags', tags }),
  })
}

async function purgeCustomByUrls(urls: string[]): Promise<void> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (config.purgeAuth) headers['Authorization'] = config.purgeAuth

  await fetch(config.purgeUrl!, {
    method: 'POST',
    headers,
    body: JSON.stringify({ type: 'urls', urls }),
  })
}

/**
 * 内容变更 → 缓存标签映射表
 *
 * 当某个实体变更时，自动清除相关标签的 CDN 缓存。
 * 避免手动管理 purge 标签。
 */
export const ENTITY_CACHE_TAGS: Record<string, string[]> = {
  Article: ['articles'],
  Page: ['pages'],
  Category: ['categories', 'articles'], // 分类变更可能影响文章列表
  Tag: ['tags', 'articles'],
  Navigation: ['navigation'],
  Link: ['links'],
  ProductSku: ['products'],
  SystemConfig: ['config'],
  Form: ['forms'],
}
