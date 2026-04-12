/**
 * HTTP 缓存中间件 v2 — 按路由/响应头细粒度控制
 *
 * 改进：
 *   - 按路由配置独立的 maxAge/sMaxAge/staleWhileRevalidate
 *   - 支持 Cache-Tag 头（CDN 精准 purge）
 *   - 支持 Surrogate-Key（Fastly/Cloudflare 兼容）
 *   - 配置化替代硬编码数组，新增路由只需改 config
 */
import type { Context, Next } from 'hono'
import crypto from 'node:crypto'

/** 路由缓存策略 */
interface CachePolicy {
  /** Cache-Control 类型 */
  visibility: 'public' | 'private' | 'no-cache' | 'no-store'
  /** 浏览器缓存秒数 */
  maxAge?: number
  /** CDN 缓存秒数（s-maxage） */
  sMaxAge?: number
  /** CDN 过期后仍可返回旧内容的秒数 */
  staleWhileRevalidate?: number
  /** 缓存标签（用于 CDN purge） */
  tags?: string[]
}

/** 默认策略 */
const DEFAULT_PUBLIC: CachePolicy = {
  visibility: 'public',
  maxAge: 60,
  sMaxAge: 300,
  staleWhileRevalidate: 600,
}

const NO_CACHE: CachePolicy = {
  visibility: 'no-store',
}

/**
 * 路由缓存策略配置表
 *
 * key 为路径前缀，value 为该前缀下所有 GET 请求的缓存策略。
 * 匹配规则：最长前缀优先。
 *
 * 新增路由时，只需在此添加一行即可。
 */
const CACHE_POLICIES: Array<{ prefix: string; policy: CachePolicy }> = [
  // —— 公开内容（可被 CDN/浏览器缓存） ——
  {
    prefix: '/api/v1/articles',
    policy: { visibility: 'public', maxAge: 120, sMaxAge: 600, staleWhileRevalidate: 1800, tags: ['articles'] },
  },
  {
    prefix: '/api/v1/pages',
    policy: { visibility: 'public', maxAge: 120, sMaxAge: 600, staleWhileRevalidate: 1800, tags: ['pages'] },
  },
  {
    prefix: '/api/v1/categories',
    policy: { visibility: 'public', maxAge: 300, sMaxAge: 3600, staleWhileRevalidate: 7200, tags: ['categories'] },
  },
  {
    prefix: '/api/v1/tags',
    policy: { visibility: 'public', maxAge: 300, sMaxAge: 3600, staleWhileRevalidate: 7200, tags: ['tags'] },
  },
  {
    prefix: '/api/v1/links',
    policy: { visibility: 'public', maxAge: 300, sMaxAge: 3600, staleWhileRevalidate: 7200, tags: ['links'] },
  },
  {
    prefix: '/api/v1/navigation',
    policy: { visibility: 'public', maxAge: 300, sMaxAge: 3600, staleWhileRevalidate: 7200, tags: ['navigation'] },
  },
  {
    prefix: '/api/v1/seo',
    policy: { visibility: 'public', maxAge: 60, sMaxAge: 300, staleWhileRevalidate: 600, tags: ['seo'] },
  },
  {
    prefix: '/api/v1/sku',
    policy: { visibility: 'public', maxAge: 60, sMaxAge: 300, staleWhileRevalidate: 600, tags: ['products'] },
  },
  {
    prefix: '/api/v1/product-attr',
    policy: { visibility: 'public', maxAge: 300, sMaxAge: 3600, staleWhileRevalidate: 7200, tags: ['products'] },
  },
  {
    prefix: '/api/v1/search',
    policy: { visibility: 'public', maxAge: 30, sMaxAge: 120, staleWhileRevalidate: 300, tags: ['search'] },
  },
  {
    prefix: '/api/v1/translation',
    policy: { visibility: 'public', maxAge: 300, sMaxAge: 3600, staleWhileRevalidate: 7200, tags: ['i18n'] },
  },
  {
    prefix: '/api/v1/rss',
    policy: { visibility: 'public', maxAge: 300, sMaxAge: 1800, staleWhileRevalidate: 3600, tags: ['rss'] },
  },

  // —— 私有内容（含用户数据，禁止 CDN 缓存） ——
  // —— 不可变资源（带 hash 的静态文件） ——
  {
    prefix: '/assets',
    policy: { visibility: 'public', maxAge: 31536000, sMaxAge: 31536000, tags: ['static'] } as CachePolicy,
  },
  {
    prefix: '/favicon',
    policy: { visibility: 'public', maxAge: 86400, sMaxAge: 604800, tags: ['static'] } as CachePolicy,
  },
  { prefix: '/api/v1/auth', policy: NO_CACHE },
  { prefix: '/api/v1/member', policy: NO_CACHE },
  { prefix: '/api/v1/dashboard', policy: NO_CACHE },
  { prefix: '/api/v1/config', policy: NO_CACHE },
  { prefix: '/api/v1/log', policy: NO_CACHE },
  { prefix: '/api/v1/system', policy: NO_CACHE },
  { prefix: '/api/v1/inquiry', policy: NO_CACHE },
  { prefix: '/api/v1/customer-service', policy: NO_CACHE },
  { prefix: '/api/v1/form', policy: NO_CACHE },
  { prefix: '/api/v1/lottery', policy: NO_CACHE },
  { prefix: '/api/v1/oauth', policy: NO_CACHE },
  { prefix: '/api/v1/import-export', policy: NO_CACHE },
  { prefix: '/api/v1/import', policy: NO_CACHE },
  { prefix: '/api/v1/user', policy: NO_CACHE },
  { prefix: '/api/v1/role', policy: NO_CACHE },
  { prefix: '/api/v1/plugin', policy: NO_CACHE },
  { prefix: '/api/v1/plugin-registry', policy: NO_CACHE },
  { prefix: '/api/v1/ab-test', policy: NO_CACHE },
  { prefix: '/api/v1/workflow', policy: NO_CACHE },
  { prefix: '/api/v1/site', policy: NO_CACHE },
  { prefix: '/api/v1/media', policy: NO_CACHE },
  { prefix: '/api/v1/comment', policy: { visibility: 'private', maxAge: 0 } },
]

/**
 * 匹配最长前缀的缓存策略
 */
function matchPolicy(path: string): CachePolicy | undefined {
  let best: CachePolicy | undefined
  let bestLen = 0
  for (const { prefix, policy } of CACHE_POLICIES) {
    if (path.startsWith(prefix) && prefix.length > bestLen) {
      best = policy
      bestLen = prefix.length
    }
  }
  return best
}

/**
 * 构建 Cache-Control 头值
 */
function buildCacheControl(policy: CachePolicy, hasAuth: boolean): string {
  switch (policy.visibility) {
    case 'no-store':
    case 'no-cache':
      return 'no-store, no-cache, must-revalidate, no-transform'
    case 'private':
      return `private, max-age=${policy.maxAge ?? 0}`
    case 'public':
      // 已认证请求降级为 private
      if (hasAuth) {
        return `private, max-age=0, no-cache`
      }
      return [
        `public`,
        `max-age=${policy.maxAge ?? 60}`,
        `s-maxage=${policy.sMaxAge ?? 300}`,
        policy.staleWhileRevalidate ? `stale-while-revalidate=${policy.staleWhileRevalidate}` : '',
        'no-transform',
      ]
        .filter(Boolean)
        .join(', ')
  }
}

/**
 * HTTP 缓存中间件 v2
 *
 * 特性：
 *   - 按路由前缀匹配独立缓存策略（最长前缀优先）
 *   - 支持 ETag（304 Not Modified）
 *   - 支持 Cache-Tag / Surrogate-Key（CDN purge）
 *   - 已认证请求自动降级为 private
 *   - 错误响应不缓存
 */
export function httpCache() {
  return async (c: Context, next: Next) => {
    // 仅缓存 GET 请求
    if (c.req.method !== 'GET') return next()

    const path = c.req.path

    // 匹配缓存策略（未匹配的路径使用默认公开策略）
    const policy = matchPolicy(path) ?? DEFAULT_PUBLIC

    // no-store 策略：设置头后直接放行
    if (policy.visibility === 'no-store') {
      c.header('Cache-Control', 'no-store, no-cache, must-revalidate, no-transform')
      return next()
    }

    await next()

    // 错误响应不缓存
    if (c.res.status >= 400) {
      c.header('Cache-Control', 'no-store')
      return
    }

    // 计算 ETag
    const body = await c.res
      .clone()
      .text()
      .catch(() => '')
    if (!body) return

    const etag = '"' + crypto.createHash('md5').update(body).digest('hex') + '"'
    const ifNoneMatch = c.req.header('if-none-match')

    // 304 Not Modified
    if (ifNoneMatch === etag) {
      return c.body(null, 304)
    }

    c.header('ETag', etag)

    // Cache-Control
    const hasAuth = !!c.req.header('authorization')
    c.header('Cache-Control', buildCacheControl(policy, hasAuth))

    // Cache-Tag（用于 CDN 按标签 purge）
    if (policy.tags?.length) {
      c.header('Cache-Tag', policy.tags.join(', '))
      c.header('Surrogate-Key', policy.tags.join(' '))
    }

    // Vary 头（确保不同 Accept-Encoding / Accept-Language 不会返回错误缓存）
    c.header('Vary', 'Accept-Encoding, Accept-Language')
  }
}
