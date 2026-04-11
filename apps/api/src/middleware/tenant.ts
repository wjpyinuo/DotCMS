/**
 * 多租户中间件
 *
 * 租户识别策略（按优先级）：
 *   1. JWT token 中的 tenantId
 *   2. 请求头 X-Tenant-ID
 *   3. 子域名匹配 (tenant.example.com → tenant)
 *
 * 识别后将 tenantId 注入：
 *   - AsyncLocalStorage（全局可访问）
 *   - c.set('tenantId', ...)（Hono 上下文）
 *   - Prisma middleware（自动追加 WHERE tenantId = ?）
 */
import type { Context, Next } from 'hono'
import { AsyncLocalStorage } from 'node:async_hooks'
import { logger } from '../utils/logger'

// ---- 租户上下文 ----

export interface TenantContext {
  tenantId: string
  tenantSlug: string
  plan: string
}

export const tenantContext = new AsyncLocalStorage<TenantContext>()

/** 获取当前请求的租户 ID */
export function getCurrentTenantId(): string | undefined {
  return tenantContext.getStore()?.tenantId
}

/** 获取当前请求的完整租户上下文 */
export function getCurrentTenant(): TenantContext | undefined {
  return tenantContext.getStore()
}

// ---- 租户解析中间件 ----

/**
 * 从请求中解析租户信息
 * 放在 auth 中间件之前
 */
export function tenantMiddleware() {
  return async (c: Context, next: Next) => {
    let tenantId: string | undefined

    // 策略 1: JWT 中的 tenantId（auth 中间件设置）
    tenantId = c.get('tenantId' as any)

    // 策略 2: 请求头
    if (!tenantId) {
      tenantId = c.req.header('X-Tenant-ID')
    }

    // 策略 3: 子域名
    if (!tenantId) {
      const host = c.req.header('Host') || ''
      const parts = host.split('.')
      if (parts.length >= 3) {
        const subdomain = parts[0]
        // 排除常见非租户子域名
        const excluded = ['www', 'api', 'admin', 'mail', 'cdn', 'static']
        if (!excluded.includes(subdomain)) {
          tenantId = subdomain // slug 作为 tenantId 的查找键
        }
      }
    }

    // 默认租户（单租户模式兼容）
    if (!tenantId) {
      tenantId = 'default'
    }

    // 构建上下文
    const ctx: TenantContext = {
      tenantId,
      tenantSlug: tenantId,
      plan: 'free', // 默认，后续可从 DB 查
    }

    // 注入到 Hono 上下文
    c.set('tenantId' as any, tenantId)

    // 在 AsyncLocalStorage 中执行后续中间件
    await tenantContext.run(ctx, async () => {
      await next()
    })
  }
}

/**
 * Prisma 租户隔离中间件
 * 自动为所有查询追加 tenantId 条件
 *
 * 使用方式：
 *   prisma.$use(createTenantPrismaMiddleware())
 */
export function createTenantPrismaMiddleware() {
  return async (params: any, next: any) => {
    const tenantId = getCurrentTenantId()
    if (!tenantId || tenantId === 'default') {
      return next(params)
    }

    // 支持租户隔离的模型列表（与 schema 中含 tenantId 的模型一致）
    const tenantModels = [
      // user.prisma
      'User',
      'Role',
      'Permission',
      'RolePermission',
      'OAuthAccount',
      // content.prisma
      'Article',
      'Category',
      'Tag',
      'Page',
      'ArticleRevision',
      'ContentRelation',
      'Comment',
      'Favorite',
      'Translation',
      // commerce.prisma
      'ProductSku',
      'ProductAttribute',
      'Inquiry',
      'Message',
      'PointLog',
      'LotteryActivity',
      'LotteryPrize',
      'LotteryDraw',
      'LotteryRecord',
      'LotteryDrawArchive',
      // system.prisma
      'Media',
      'Navigation',
      'Redirect',
      'SystemConfig',
      'OperationLog',
      'Link',
      'Form',
      'FormSubmission',
      'CustomerServiceSession',
      'CustomerServiceMessage',
      'Webhook',
      'ContentModel',
      'ContentModelField',
      'ContentEntry',
      'Plugin',
      'OperationLogArchive',
    ]

    if (tenantModels.includes(params.model)) {
      // 查询操作：自动追加 tenantId
      if (['findMany', 'findFirst', 'findUnique', 'count', 'aggregate', 'groupBy'].includes(params.action)) {
        params.args = params.args || {}
        params.args.where = { ...params.args.where, tenantId }
      }

      // 写入操作：自动设置 tenantId
      if (['create', 'createMany'].includes(params.action)) {
        params.args = params.args || {}
        if (params.args.data) {
          if (Array.isArray(params.args.data)) {
            params.args.data = params.args.data.map((d: any) => ({ ...d, tenantId }))
          } else {
            params.args.data = { ...params.args.data, tenantId }
          }
        }
      }

      // 更新/删除操作：自动追加 tenantId 到 where
      if (['update', 'updateMany', 'delete', 'deleteMany', 'upsert'].includes(params.action)) {
        params.args = params.args || {}
        params.args.where = { ...params.args.where, tenantId }
      }
    }

    return next(params)
  }
}
