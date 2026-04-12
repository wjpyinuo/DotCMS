/**
 * Feature Flags — 运行时灰度发布
 *
 * 能力：
 *   - 百分比灰度：按用户 ID 哈希决定是否命中
 *   - 用户/租户定向：指定用户或租户强制开启/关闭
 *   - 时间窗口：设置 feature 的生效/过期时间
 *   - 管理 API：后台 CRUD feature flags
 *   - 中间件注入：自动将 flags 注入 Hono context
 *
 * 存储：system_config 表（key = feature:flagName）
 *
 * 用法：
 *   // 路由中检查
 *   if (c.get('features')?.newEditor) { ... }
 *
 *   // 代码中直接检查
 *   if (await featureFlags.isEnabled('newEditor', { userId, tenantId })) { ... }
 */
import { z } from 'zod'
import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { prisma } from '../utils/prisma-client'
import { authGuard, requirePermission } from '../middleware/auth'
import { logger } from '../utils/logger'
import type { Context, Next } from 'hono'
import crypto from 'node:crypto'

// ===== Schema =====

const featureFlagSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(50)
    .regex(/^[a-zA-Z][a-zA-Z0-9_-]*$/, '名称须以字母开头，仅含字母数字_-'),
  description: z.string().max(200).optional(),
  enabled: z.boolean().default(false),
  /** 全局百分比（0-100），0=全关，100=全开 */
  percentage: z.number().int().min(0).max(100).default(0),
  /** 强制开启的用户 ID 列表 */
  enabledUsers: z.array(z.string()).default([]),
  /** 强制关闭的用户 ID 列表 */
  disabledUsers: z.array(z.string()).default([]),
  /** 强制开启的租户 ID 列表 */
  enabledTenants: z.array(z.string()).default([]),
  /** 强制关闭的租户 ID 列表 */
  disabledTenants: z.array(z.string()).default([]),
  /** 生效时间（ISO 8601） */
  startsAt: z.string().datetime().optional(),
  /** 过期时间（ISO 8601） */
  endsAt: z.string().datetime().optional(),
})

const updateFeatureFlagSchema = featureFlagSchema.partial().omit({ name: true })

// ===== 类型 =====

interface FeatureFlag {
  name: string
  description?: string
  enabled: boolean
  percentage: number
  enabledUsers: string[]
  disabledUsers: string[]
  enabledTenants: string[]
  disabledTenants: string[]
  startsAt?: string
  endsAt?: string
}

// ===== 核心逻辑 =====

/** 缓存（5 分钟刷新一次） */
let flagCache: Map<string, FeatureFlag> = new Map()
let cacheExpiry = 0
const CACHE_TTL_MS = 5 * 60 * 1000

async function loadFlags(): Promise<Map<string, FeatureFlag>> {
  if (Date.now() < cacheExpiry && flagCache.size > 0) return flagCache

  try {
    const configs = await prisma.systemConfig.findMany({
      where: { group: 'feature-flags' },
    })
    flagCache = new Map()
    for (const cfg of configs) {
      try {
        const flag = JSON.parse(cfg.value) as FeatureFlag
        flagCache.set(flag.name, flag)
      } catch (err) {
        logger.debug('[FeatureFlags] 跳过损坏配置:', err)
      }
    }
    cacheExpiry = Date.now() + CACHE_TTL_MS
  } catch {
    // DB 不可用时用缓存兜底
  }
  return flagCache
}

/**
 * 基于用户 ID 的一致性哈希：同一用户始终得到相同结果
 */
function hashPercentage(userId: string, flagName: string): number {
  const h = crypto.createHash('md5').update(`${flagName}:${userId}`).digest()
  return ((h[0] << 8) | h[1]) % 100 // 0-99
}

/**
 * 检查 feature flag 是否对当前上下文启用
 */
export async function isEnabled(flagName: string, ctx: { userId?: string; tenantId?: string }): Promise<boolean> {
  const flags = await loadFlags()
  const flag = flags.get(flagName)

  // flag 不存在或未启用 → 关
  if (!flag || !flag.enabled) return false

  // 时间窗口检查
  const now = Date.now()
  if (flag.startsAt && now < new Date(flag.startsAt).getTime()) return false
  if (flag.endsAt && now > new Date(flag.endsAt).getTime()) return false

  // 数组字段兜底
  const enabledUsers = flag.enabledUsers || []
  const disabledUsers = flag.disabledUsers || []
  const enabledTenants = flag.enabledTenants || []
  const disabledTenants = flag.disabledTenants || []

  // 用户定向（优先级最高）
  if (ctx.userId) {
    if (disabledUsers.includes(ctx.userId)) return false
    if (enabledUsers.includes(ctx.userId)) return true
  }

  // 租户定向
  if (ctx.tenantId) {
    if (disabledTenants.includes(ctx.tenantId)) return false
    if (enabledTenants.includes(ctx.tenantId)) return true
  }

  // 百分比灰度
  if (flag.percentage >= 100) return true
  if (flag.percentage <= 0) return false

  const userId = ctx.userId || 'anonymous'
  const hash = hashPercentage(userId, flagName)
  return hash < flag.percentage
}

/**
 * 批量检查（一次加载缓存，避免多次 DB 查询）
 */
export async function getFlagsForContext(ctx: {
  userId?: string
  tenantId?: string
}): Promise<Record<string, boolean>> {
  const flags = await loadFlags()
  const result: Record<string, boolean> = {}

  for (const [name] of flags) {
    result[name] = await isEnabled(name, ctx)
  }
  return result
}

/** 清除缓存（创建/更新/删除 flag 后调用） */
export function invalidateFlagCache() {
  cacheExpiry = 0
  flagCache = new Map()
}

// ===== Hono 中间件 =====

declare module 'hono' {
  interface ContextVariableMap {
    features: Record<string, boolean>
  }
}

/**
 * Feature Flag 中间件 — 自动将当前用户的 flags 注入 c.get('features')
 */
export function featureFlagMiddleware() {
  return async (c: Context, next: Next) => {
    const userId = c.get('user' as never as string)?.id
    const tenantId = c.get('tenantId' as never as string)
    const features = await getFlagsForContext({ userId, tenantId })
    c.set('features', features)
    await next()
  }
}

// ===== 管理 API =====

export const featureFlagRoutes = new Hono()
  // 列表
  .get('/', authGuard, requirePermission('config:manage'), async (c) => {
    const configs = await prisma.systemConfig.findMany({
      where: { group: 'feature-flags' },
      orderBy: { createdAt: 'desc' },
    })
    const flags = configs
      .map((cfg) => {
        try {
          return JSON.parse(cfg.value)
        } catch {
          return null
        }
      })
      .filter(Boolean)
    return c.json({ code: 200, data: { items: flags, total: flags.length } })
  })

  // 创建
  .post('/', authGuard, requirePermission('config:manage'), zValidator('json', featureFlagSchema), async (c) => {
    const body = c.req.valid('json')

    const existing = await prisma.systemConfig.findFirst({
      where: { key: `feature:${body.name}`, group: 'feature-flags' },
    })
    if (existing) {
      return c.json({ code: 409, message: 'Feature flag 已存在' }, 409)
    }

    await prisma.systemConfig.create({
      data: {
        key: `feature:${body.name}`,
        value: JSON.stringify(body),
        group: 'feature-flags',
      },
    })

    invalidateFlagCache()
    logger.info(`[FeatureFlag] 创建: ${body.name}`)
    return c.json({ code: 201, message: 'Feature flag 已创建', data: body }, 201)
  })

  // 更新
  .put(
    '/:name',
    authGuard,
    requirePermission('config:manage'),
    zValidator('json', updateFeatureFlagSchema),
    async (c) => {
      const name = c.req.param('name')
      const body = c.req.valid('json')

      const existing = await prisma.systemConfig.findFirst({
        where: { key: `feature:${name}`, group: 'feature-flags' },
      })
      if (!existing) {
        return c.json({ code: 404, message: 'Feature flag 不存在' }, 404)
      }

      const old = JSON.parse(existing.value)
      const updated = { ...old, ...body, name }

      await prisma.systemConfig.update({
        where: { id: existing.id },
        data: { value: JSON.stringify(updated) },
      })

      invalidateFlagCache()
      logger.info(`[FeatureFlag] 更新: ${name}`)
      return c.json({ code: 200, message: '已更新', data: updated })
    },
  )

  // 删除
  .delete('/:name', authGuard, requirePermission('config:manage'), async (c) => {
    const name = c.req.param('name')
    await prisma.systemConfig.deleteMany({
      where: { key: `feature:${name}`, group: 'feature-flags' },
    })
    invalidateFlagCache()
    logger.info(`[FeatureFlag] 删除: ${name}`)
    return c.json({ code: 200, message: '已删除' })
  })

  // 前端查询当前用户可用 flags（公开，只返回 boolean 不返回配置细节）
  .get('/evaluate', async (c) => {
    const userId = c.get('user' as never as string)?.id
    const tenantId = c.get('tenantId' as never as string)
    const features = await getFlagsForContext({ userId, tenantId })
    return c.json({ code: 200, data: features })
  })
