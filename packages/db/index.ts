import { PrismaClient } from './prisma/generated/client/client'
import { generateUlid } from '@dotcms/shared/id'

export { PrismaClient }

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient }

const basePrisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['query', 'warn', 'error'] : ['error'],
})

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
  (basePrisma.$extends({
    query: {
      $allModels: {
        async create({ args, query }) {
          // 如果模型有 id 字段且未提供值，自动生成 ULID
          if (args.data && typeof args.data === 'object' && !('id' in args.data)) {
            ;(args.data as Record<string, unknown>).id = generateUlid()
          }
          return query(args)
        },
        async createMany({ args, query }) {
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
  }) as unknown as PrismaClient)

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
