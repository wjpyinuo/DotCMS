/**
 * 多站点支持
 *
 * 通过站点标识隔离数据。每个请求携带站点 ID（Header / Cookie / 子域名）。
 * 路由: CRUD 站点管理 + 数据隔离中间件
 */
import { Hono } from 'hono'
import { z } from 'zod'
import { zValidator } from '@hono/zod-validator'
import { prisma } from '../utils/prisma-client'
import { authGuard, requirePermission } from '../middleware/auth'
import { logger } from '../utils/logger'
import { AppError } from '../utils/errors'
import { AsyncLocalStorage } from 'node:async_hooks'
import type { Context, Next } from 'hono'

// ===== 站点上下文 =====

declare module 'hono' {
  interface ContextVariableMap {
    siteId: string | null
  }
}

/** 站点 AsyncLocalStorage — Prisma 中间件可全局访问 */
export const siteContext = new AsyncLocalStorage<{ siteId: string }>()

/** 获取当前请求的站点 ID */
export function getCurrentSiteId(): string | undefined {
  return siteContext.getStore()?.siteId
}

const SITE_HEADER = 'x-site-id'

/**
 * 站点解析中间件
 * 优先级: Header > Cookie > 子域名 > 默认站点
 */
export async function siteMiddleware(c: Context, next: Next) {
  // 从 Header 获取
  let siteId = c.req.header(SITE_HEADER) || null

  // 从 Cookie 获取
  if (!siteId) {
    const cookie = c.req.header('cookie') || ''
    const match = cookie.match(/(?:^|;\s*)site_id=([^;]*)/)
    if (match) siteId = match[1]
  }

  // 从子域名推断
  if (!siteId) {
    const host = c.req.header('host') || ''
    const subdomain = host.split('.')[0]
    if (subdomain && subdomain !== 'www' && subdomain !== 'api' && subdomain !== 'admin') {
      // 查询子域名对应的站点（兼容 site:domain: 和 site:subdomain: 两种 key）
      try {
        const site = await prisma.systemConfig.findFirst({
          where: {
            group: 'sites',
            OR: [
              { key: `site:subdomain:${subdomain}` },
              { key: `site:domain:${host}` },
            ],
          },
        })
        if (site) siteId = site.value
      } catch { /* ignore */ }
    }
  }

  const resolved = siteId || 'default'
  c.set('siteId', resolved)

  // 在 AsyncLocalStorage 中执行后续中间件
  await siteContext.run({ siteId: resolved }, async () => {
    await next()
  })
}

/**
 * 构建站点级查询条件
 *
 * 为所有含 siteId 的模型自动注入 WHERE siteId = ?。
 * 默认站点（'default'）不添加过滤，兼容单站点模式。
 */
export function siteWhere(c: Context, extra: Record<string, any> = {}): Record<string, any> {
  const siteId = c.get('siteId')
  if (!siteId || siteId === 'default') return extra
  return { ...extra, siteId }
}

/**
 * 含 siteId 字段的模型列表
 */
const SITE_MODELS = [
  'Article',
  'Category',
  'Tag',
  'Page',
  'Comment',
]

/**
 * Prisma 站点隔离中间件
 * 自动为所有站点级查询追加 siteId 条件
 *
 * 使用方式：prisma.$use(createSitePrismaMiddleware())
 */
export function createSitePrismaMiddleware() {
  return async (params: Record<string, unknown>, next: (params: Record<string, unknown>) => Promise<unknown>) => {
    const siteId = getCurrentSiteId()
    if (!siteId || siteId === 'default') {
      return next(params)
    }

    if (!SITE_MODELS.includes(params.model)) {
      return next(params)
    }

    // 查询操作：追加 siteId 条件
    if (['findMany', 'findFirst', 'findFirstOrThrow', 'findUniqueOrThrow', 'count', 'aggregate', 'groupBy'].includes(params.action)) {
      params.args = params.args || {}
      params.args.where = { ...params.args.where, siteId }
    }

    // findUnique 重写为 findFirst（确保 siteId 生效）
    if (params.action === 'findUnique') {
      params.action = 'findFirst'
      params.args = params.args || {}
      params.args.where = { ...params.args.where, siteId }
    }

    // 写入操作：注入 siteId
    if (['create', 'createMany'].includes(params.action)) {
      params.args = params.args || {}
      if (params.args.data) {
        if (Array.isArray(params.args.data)) {
          params.args.data = params.args.data.map((d: Record<string, unknown>) => ({ ...d, siteId }))
        } else {
          params.args.data = { ...params.args.data, siteId }
        }
      }
    }

    // 更新/删除：追加 siteId 到 where
    if (['update', 'updateMany', 'delete', 'deleteMany'].includes(params.action)) {
      params.args = params.args || {}
      params.args.where = { ...params.args.where, siteId }
    }

    // Upsert：where + create 注入 siteId
    if (params.action === 'upsert') {
      params.args = params.args || {}
      params.args.where = { ...params.args.where, siteId }
      if (params.args.create) {
        params.args.create = { ...params.args.create, siteId }
      }
    }

    return next(params)
  }
}

// ===== 站点 CRUD =====

const createSiteSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(50).regex(/^[a-z0-9-]+$/),
  domain: z.string().max(200).optional(),
  description: z.string().max(500).optional(),
  isActive: z.boolean().default(true),
})

const updateSiteSchema = createSiteSchema.partial()

export const siteRoutes = new Hono()
  // 站点列表
  .get('/', authGuard, requirePermission('config:manage'), async (c) => {
    const configs = await prisma.systemConfig.findMany({
      where: { group: 'sites' },
      orderBy: { createdAt: 'asc' },
    })

    const sites = configs.map(cfg => {
      try { return JSON.parse(cfg.value) } catch { return { id: cfg.key, name: cfg.key } }
    })

    return c.json({ code: 200, data: { items: sites, total: sites.length } })
  })

  // 创建站点
  .post('/', authGuard, requirePermission('config:manage'), zValidator('json', createSiteSchema), async (c) => {
    const body = c.req.valid('json')

    const existing = await prisma.systemConfig.findFirst({
      where: { key: `site:${body.slug}`, group: 'sites' },
    })
    if (existing) throw AppError.conflict('站点标识已存在')

    const siteData = {
      id: body.slug,
      ...body,
      createdAt: new Date().toISOString(),
    }

    await prisma.systemConfig.create({
      data: {
        key: `site:${body.slug}`,
        value: JSON.stringify(siteData),
        group: 'sites',
      },
    })

    // 如果有域名，创建域名映射 + 子域名映射
    if (body.domain) {
      await prisma.systemConfig.create({
        data: {
          key: `site:domain:${body.domain}`,
          value: body.slug,
          group: 'sites',
        },
      })
      // 子域名映射（blog.example.com → blog）
      const subdomain = body.domain.split('.')[0]
      if (subdomain) {
        await prisma.systemConfig.create({
          data: {
            key: `site:subdomain:${subdomain}`,
            value: body.slug,
            group: 'sites',
          },
        })
      }
    }

    logger.info(`[MultiSite] 创建站点: ${body.name} (${body.slug})`)
    return c.json({ code: 201, message: '站点创建成功', data: siteData })
  })

  // 更新站点
  .put('/:slug', authGuard, requirePermission('config:manage'), zValidator('json', updateSiteSchema), async (c) => {
    const slug = c.req.param('slug')
    const body = c.req.valid('json')

    const existing = await prisma.systemConfig.findFirst({
      where: { key: `site:${slug}`, group: 'sites' },
    })
    if (!existing) throw AppError.notFound('站点不存在')

    const oldData = JSON.parse(existing.value)
    const newData = { ...oldData, ...body, updatedAt: new Date().toISOString() }

    await prisma.systemConfig.update({
      where: { id: existing.id },
      data: { value: JSON.stringify(newData) },
    })

    logger.info(`[MultiSite] 更新站点: ${slug}`)
    return c.json({ code: 200, message: '站点已更新', data: newData })
  })

  // 删除站点
  .delete('/:slug', authGuard, requirePermission('config:manage'), async (c) => {
    const slug = c.req.param('slug')
    if (slug === 'default') throw AppError.badRequest('不能删除默认站点')

    await prisma.systemConfig.deleteMany({
      where: { key: { startsWith: `site:` }, group: 'sites', value: slug },
    })
    await prisma.systemConfig.deleteMany({
      where: { key: `site:${slug}`, group: 'sites' },
    })

    logger.info(`[MultiSite] 删除站点: ${slug}`)
    return c.json({ code: 200, message: '站点已删除' })
  })

  // 获取当前站点信息
  .get('/current', async (c) => {
    const siteId = c.get('siteId') || 'default'
    if (siteId === 'default') {
      return c.json({ code: 200, data: { id: 'default', name: '默认站点', slug: 'default' } })
    }

    const config = await prisma.systemConfig.findFirst({
      where: { key: `site:${siteId}`, group: 'sites' },
    })

    if (!config) {
      return c.json({ code: 200, data: { id: 'default', name: '默认站点', slug: 'default' } })
    }

    return c.json({ code: 200, data: JSON.parse(config.value) })
  })
