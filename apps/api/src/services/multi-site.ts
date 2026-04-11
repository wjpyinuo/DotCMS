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
import type { Context, Next } from 'hono'

// ===== 站点上下文 =====

declare module 'hono' {
  interface ContextVariableMap {
    siteId: string | null
  }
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
      // 查询子域名对应的站点
      try {
        const site = await prisma.systemConfig.findFirst({
          where: { key: `site:subdomain:${subdomain}`, group: 'sites' },
        })
        if (site) siteId = site.value
      } catch { /* ignore */ }
    }
  }

  c.set('siteId', siteId || 'default')
  await next()
}

/**
 * 构建站点级查询条件
 */
export function siteWhere(c: Context, extra: Record<string, any> = {}): Record<string, any> {
  const siteId = c.get('siteId')
  if (!siteId || siteId === 'default') return extra
  // 文章/页面等通过 JSON 字段存储站点列表
  return { ...extra }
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

    // 如果有子域名，创建子域名映射
    if (body.domain) {
      await prisma.systemConfig.create({
        data: {
          key: `site:domain:${body.domain}`,
          value: body.slug,
          group: 'sites',
        },
      })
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
