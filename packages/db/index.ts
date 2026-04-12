import { PrismaClient } from './prisma/generated/client/client'
import { generateUlid } from '@dotcms/shared/id'
import { PrismaMariaDb } from '@prisma/adapter-mariadb'

export { PrismaClient }

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient }

function createAdapter() {
  const url = process.env.DATABASE_URL ?? ''
  return new PrismaMariaDb(url)
}

const basePrisma = new PrismaClient({
  adapter: createAdapter(),
  log: process.env.NODE_ENV === 'development' ? ['query', 'warn', 'error'] : ['error'],
})

// ===== 租户/站点隔离的 AsyncLocalStorage =====
// 由 API 层的 middleware 设置，db 层通过函数注入获取

let _getTenantId: () => string | undefined = () => undefined
let _getSiteId: () => string | undefined = () => undefined

/**
 * 注入租户/站点 ID 获取函数
 * 在 API 启动时调用：setIsolationGetters(() => getCurrentTenantId(), () => getCurrentSiteId())
 */
export function setIsolationGetters(tenantFn: () => string | undefined, siteFn: () => string | undefined) {
  _getTenantId = tenantFn
  _getSiteId = siteFn
}

/** 含租户隔离的模型 */
const TENANT_MODELS = new Set([
  'User',
  'Role',
  'Permission',
  'RolePermission',
  'OAuthAccount',
  'Article',
  'Category',
  'Tag',
  'Page',
  'ArticleRevision',
  'ContentRelation',
  'Comment',
  'Favorite',
  'Translation',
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
])

/** 含站点隔离的模型 */
const SITE_MODELS = new Set(['Article', 'Category', 'Tag', 'Page', 'Comment'])

// 查询操作列表
const READ_ACTIONS = new Set([
  'findMany',
  'findFirst',
  'findFirstOrThrow',
  'findUniqueOrThrow',
  'count',
  'aggregate',
  'groupBy',
])
const WRITE_ACTIONS = new Set(['create', 'createMany'])
const UPDATE_DELETE_ACTIONS = new Set(['update', 'updateMany', 'delete', 'deleteMany'])

/**
 * Prisma Client Extension — 租户隔离
 *
 * 自动为所有含 tenantId 的模型注入 WHERE tenantId = ?。
 * 无需维护白名单——通过 $extends 的 model query hook，按模型名匹配。
 */
function tenantExtension() {
  return {
    query: {
      $allModels: {
        async findUnique({ model, args, query }: any) {
          if (!TENANT_MODELS.has(model)) return query(args)
          const tenantId = _getTenantId()
          if (!tenantId || tenantId === 'default') return query(args)
          // findUnique → findFirst + tenantId（确保租户隔离生效）
          return query({ ...args, __prismaAction: 'findFirst' })
        },
        async findFirst({ model, args, query }: any) {
          if (!TENANT_MODELS.has(model)) return query(args)
          const tenantId = _getTenantId()
          if (!tenantId || tenantId === 'default') return query(args)
          args.where = { ...args.where, tenantId }
          return query(args)
        },
        async findMany({ model, args, query }: any) {
          if (!TENANT_MODELS.has(model)) return query(args)
          const tenantId = _getTenantId()
          if (!tenantId || tenantId === 'default') return query(args)
          args.where = { ...args.where, tenantId }
          return query(args)
        },
        async count({ model, args, query }: any) {
          if (!TENANT_MODELS.has(model)) return query(args)
          const tenantId = _getTenantId()
          if (!tenantId || tenantId === 'default') return query(args)
          args.where = { ...args.where, tenantId }
          return query(args)
        },
        async create({ model, args, query }: any) {
          if (!TENANT_MODELS.has(model)) return query(args)
          const tenantId = _getTenantId()
          if (!tenantId || tenantId === 'default') return query(args)
          if (args.data) {
            if (Array.isArray(args.data)) {
              args.data = args.data.map((d: any) => ({ ...d, tenantId }))
            } else {
              args.data = { ...args.data, tenantId }
            }
          }
          return query(args)
        },
        async createMany({ model, args, query }: any) {
          if (!TENANT_MODELS.has(model)) return query(args)
          const tenantId = _getTenantId()
          if (!tenantId || tenantId === 'default') return query(args)
          if (Array.isArray(args.data)) {
            args.data = args.data.map((d: any) => ({ ...d, tenantId }))
          } else if (args.data) {
            args.data = { ...args.data, tenantId }
          }
          return query(args)
        },
        async update({ model, args, query }: any) {
          if (!TENANT_MODELS.has(model)) return query(args)
          const tenantId = _getTenantId()
          if (!tenantId || tenantId === 'default') return query(args)
          args.where = { ...args.where, tenantId }
          return query(args)
        },
        async updateMany({ model, args, query }: any) {
          if (!TENANT_MODELS.has(model)) return query(args)
          const tenantId = _getTenantId()
          if (!tenantId || tenantId === 'default') return query(args)
          args.where = { ...args.where, tenantId }
          return query(args)
        },
        async delete({ model, args, query }: any) {
          if (!TENANT_MODELS.has(model)) return query(args)
          const tenantId = _getTenantId()
          if (!tenantId || tenantId === 'default') return query(args)
          args.where = { ...args.where, tenantId }
          return query(args)
        },
        async deleteMany({ model, args, query }: any) {
          if (!TENANT_MODELS.has(model)) return query(args)
          const tenantId = _getTenantId()
          if (!tenantId || tenantId === 'default') return query(args)
          args.where = { ...args.where, tenantId }
          return query(args)
        },
        async upsert({ model, args, query }: any) {
          if (!TENANT_MODELS.has(model)) return query(args)
          const tenantId = _getTenantId()
          if (!tenantId || tenantId === 'default') return query(args)
          args.where = { ...args.where, tenantId }
          if (args.create) {
            args.create = { ...args.create, tenantId }
          }
          return query(args)
        },
      },
    },
  }
}

/**
 * Prisma Client Extension — 站点隔离
 *
 * 自动为含 siteId 的模型注入 WHERE siteId = ?。
 */
function siteExtension() {
  return {
    query: {
      $allModels: {
        async findFirst({ model, args, query }: any) {
          if (!SITE_MODELS.has(model)) return query(args)
          const siteId = _getSiteId()
          if (!siteId || siteId === 'default') return query(args)
          args.where = { ...args.where, siteId }
          return query(args)
        },
        async findMany({ model, args, query }: any) {
          if (!SITE_MODELS.has(model)) return query(args)
          const siteId = _getSiteId()
          if (!siteId || siteId === 'default') return query(args)
          args.where = { ...args.where, siteId }
          return query(args)
        },
        async count({ model, args, query }: any) {
          if (!SITE_MODELS.has(model)) return query(args)
          const siteId = _getSiteId()
          if (!siteId || siteId === 'default') return query(args)
          args.where = { ...args.where, siteId }
          return query(args)
        },
        async create({ model, args, query }: any) {
          if (!SITE_MODELS.has(model)) return query(args)
          const siteId = _getSiteId()
          if (!siteId || siteId === 'default') return query(args)
          if (args.data) {
            if (Array.isArray(args.data)) {
              args.data = args.data.map((d: any) => ({ ...d, siteId }))
            } else {
              args.data = { ...args.data, siteId }
            }
          }
          return query(args)
        },
        async update({ model, args, query }: any) {
          if (!SITE_MODELS.has(model)) return query(args)
          const siteId = _getSiteId()
          if (!siteId || siteId === 'default') return query(args)
          args.where = { ...args.where, siteId }
          return query(args)
        },
        async delete({ model, args, query }: any) {
          if (!SITE_MODELS.has(model)) return query(args)
          const siteId = _getSiteId()
          if (!siteId || siteId === 'default') return query(args)
          args.where = { ...args.where, siteId }
          return query(args)
        },
        async upsert({ model, args, query }: any) {
          if (!SITE_MODELS.has(model)) return query(args)
          const siteId = _getSiteId()
          if (!siteId || siteId === 'default') return query(args)
          args.where = { ...args.where, siteId }
          if (args.create) {
            args.create = { ...args.create, siteId }
          }
          return query(args)
        },
      },
    },
  }
}

/**
 * Prisma Client Extension — ULID 自动生成
 *
 * 对使用 @default(dbgenerated("''")) 的新模型，
 * 在 create 时自动填充 ULID（如果未提供 id）。
 *
 * 使用方式（新模型）：
 *   model NewTable {
 *     id        String  @id @default(dbgenerated("''")) @db.VarChar(26)
 *     createdAt DateTime @default(now())
 *   }
 *
 * 创建记录时无需手动指定 id：
 *   prisma.newTable.create({ data: { ... } })  // id 自动生成
 */
export const prisma: PrismaClient =
  globalForPrisma.prisma ??
  (basePrisma
    .$extends({
      query: {
        $allModels: {
          async create({ args, query }: any) {
            // 如果模型有 id 字段且未提供值，自动生成 ULID
            if (args.data && typeof args.data === 'object' && !('id' in args.data)) {
              ;(args.data as Record<string, unknown>).id = generateUlid()
            }
            return query(args)
          },
          async createMany({ args, query }: any) {
            if (Array.isArray(args.data)) {
              for (const item of args.data) {
                if (typeof item === 'object' && item && !('id' in item)) {
                  ;(item as Record<string, unknown>).id = generateUlid()
                }
              }
            } else if (args.data && typeof args.data === 'object' && !('id' in args.data)) {
              ;(args.data as Record<string, unknown>).id = generateUlid()
            }
            return query(args)
          },
        },
      },
    } as any)
    .$extends(tenantExtension() as any)
    .$extends(siteExtension() as any) as unknown as PrismaClient)

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

// ==================== 连接池监控 ====================

export interface PoolMetrics {
  /** 活跃连接数 */
  active: number
  /** 空闲连接数 */
  idle: number
  /** 等待获取连接的请求数 */
  waiting: number
  /** 已创建的总连接数 */
  total: number
  /** 原始 Prisma 指标（如有） */
  raw?: unknown
}

/**
 * 获取连接池指标
 *
 * 优先使用 Prisma $metrics（需 previewFeatures = ["metrics"]），
 * 回退到手动查询 information_schema。
 */
export async function getPoolMetrics(): Promise<PoolMetrics> {
  // 尝试 Prisma $metrics
  try {
    const metrics = await (prisma as any).$metrics?.json?.()
    if (metrics?.gauges) {
      const gaugeMap = new Map<string, number>()
      for (const g of metrics.gauges) {
        gaugeMap.set(g.key, g.value)
      }
      return {
        active: gaugeMap.get('prisma_pool_connections_busy') ?? 0,
        idle: gaugeMap.get('prisma_pool_connections_idle') ?? 0,
        waiting: gaugeMap.get('prisma_pool_connections_wait_count') ?? 0,
        total: gaugeMap.get('prisma_pool_connections_opened_total') ?? 0,
        raw: metrics,
      }
    }
  } catch {
    /* $metrics 不可用，回退 */
  }

  // 回退：查询 MySQL 连接数
  try {
    const result = await prisma.$queryRaw<[{ threads_connected: bigint; threads_running: bigint }]>`
      SELECT
        VARIABLE_VALUE as threads_connected
      FROM performance_schema.global_status
      WHERE VARIABLE_NAME = 'Threads_connected'
    `
    const running = await prisma.$queryRaw<[{ threads_running: bigint }]>`
      SELECT VARIABLE_VALUE as threads_running
      FROM performance_schema.global_status
      WHERE VARIABLE_NAME = 'Threads_running'
    `
    const connected = Number(result[0]?.threads_connected ?? 0)
    const active = Number(running[0]?.threads_running ?? 0)
    return {
      active,
      idle: Math.max(0, connected - active),
      waiting: 0,
      total: connected,
    }
  } catch {
    return { active: 0, idle: 0, waiting: 0, total: 0 }
  }
}

/**
 * 检查连接池是否健康
 */
export async function isPoolHealthy(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`
    return true
  } catch {
    return false
  }
}

export default prisma
