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

// ---- 非租户子域名排除列表（可配置） ----
const EXCLUDED_SUBDOMAINS = new Set([
  'www', 'api', 'admin', 'mail', 'cdn', 'static', 'staging', 'dev', 'test', 'demo',
  'app', 'portal', 'status', 'docs', 'blog', 'shop', 'store', 'm', 'mobile',
])

/**
 * 从 Host 头提取子域名
 * 正确处理带端口号的情况：tenant.example.com:3000 → tenant
 */
function extractSubdomain(host: string): string | null {
  // 去掉端口号
  const withoutPort = host.split(':')[0]
  const parts = withoutPort.split('.')

  // 需要至少 3 段（subdomain.domain.tld）
  if (parts.length < 3) return null

  const subdomain = parts[0]
  if (EXCLUDED_SUBDOMAINS.has(subdomain)) return null

  return subdomain
}

/**
 * 从请求中解析租户信息
 * 放在 auth 中间件之前
 */
export function tenantMiddleware() {
  return async (c: Context, next: Next) => {
    let tenantId: string | undefined

    // 策略 1: JWT 中的 tenantId（auth 中间件设置）
    tenantId = c.get('tenantId' as never as string)

    // 策略 2: 请求头
    if (!tenantId) {
      tenantId = c.req.header('X-Tenant-ID')
    }

    // 策略 3: 子域名（正确处理端口号）
    if (!tenantId) {
      const host = c.req.header('Host') || ''
      tenantId = extractSubdomain(host) ?? undefined
    }

    // 默认租户（单租户模式兼容）
    if (!tenantId) {
      tenantId = 'default'
    }

    // 从数据库查询租户信息（含 plan 限制）
    let plan = 'free'
    let tenantSlug = tenantId
    if (tenantId !== 'default') {
      try {
        const { prisma } = await import('@dotcms/db')
        const tenant = await prisma.tenant.findFirst({
          where: { slug: tenantId, status: 1, deletedAt: null },
          select: { plan: true, slug: true },
        })
        if (tenant) {
          plan = tenant.plan
          tenantSlug = tenant.slug
        }
      } catch {
        // 数据库不可用时降级为 free plan（启动阶段/单租户模式）
      }
    }

    // 构建上下文
    const ctx: TenantContext = {
      tenantId,
      tenantSlug,
      plan,
    }

    // 注入到 Hono 上下文
    c.set('tenantId' as never as string, tenantId)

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
 *
 * ⚠️ 重要说明：
 *   - findUnique: Prisma 要求 where 仅包含唯一约束字段。
 *     为避免约束冲突，findUnique 不注入 tenantId（改用 findFirst 时自动生效）。
 *     如果业务需要租户级 findUnique，请改用 findFirst + where: { id, tenantId }。
 *   - upsert: 需要在 where/update/create 三处同时注入 tenantId。
 */
export function createTenantPrismaMiddleware() {
  return async (params: Record<string, unknown>, next: (params: Record<string, unknown>) => Promise<unknown>) => {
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

    if (!tenantModels.includes(params.model)) {
      return next(params)
    }

    // ---- 查询操作 ----
    if (['findMany', 'findFirst', 'findUniqueOrThrow', 'findFirstOrThrow', 'count', 'aggregate', 'groupBy'].includes(params.action)) {
      params.args = params.args || {}
      params.args.where = { ...params.args.where, tenantId }
    }

    // findUnique 防御层：所有 repository 已迁移至 findFirst，
    // 此处保留重写逻辑作为安全网，命中时记录审计日志以便发现遗漏。
    if (params.action === 'findUnique') {
      params.action = 'findFirst'
      params.args = params.args || {}
      params.args.where = { ...params.args.where, tenantId }
      // 审计：记录 findUnique 残留调用，便于持续清理
      logger.warn(
        `[TenantGuard] ⚠ findUnique 残留: ${params.model} — 请迁移至 findFirst 以确保租户隔离`,
      )
    }

    // ---- 写入操作 ----
    if (['create', 'createMany'].includes(params.action)) {
      params.args = params.args || {}
      if (params.args.data) {
        if (Array.isArray(params.args.data)) {
          params.args.data = params.args.data.map((d: Record<string, unknown>) => ({ ...d, tenantId }))
        } else {
          params.args.data = { ...params.args.data, tenantId }
        }
      }
    }

    // ---- 更新/删除操作 ----
    if (['update', 'updateMany', 'delete', 'deleteMany'].includes(params.action)) {
      params.args = params.args || {}
      params.args.where = { ...params.args.where, tenantId }
    }

    // ---- Upsert 特殊处理 ----
    // 需要在 where/update/create 三处注入 tenantId
    if (params.action === 'upsert') {
      params.args = params.args || {}
      // where: 追加 tenantId（用于查找现有记录）
      params.args.where = { ...params.args.where, tenantId }
      // update: 正常执行，不额外注入（更新操作不应修改 tenantId）
      // create: 注入 tenantId
      if (params.args.create) {
        params.args.create = { ...params.args.create, tenantId }
      }
    }

    return next(params)
  }
}
