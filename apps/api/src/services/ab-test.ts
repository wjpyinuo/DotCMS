/**
 * A/B 测试服务
 *
 * 简单但实用的 A/B 测试:
 * - 创建实验（两个版本的内容）
 * - 前端请求时随机分配变体
 * - 记录展示和转化
 * - 计算转化率
 */
import { Hono } from 'hono'
import { z } from 'zod'
import { zValidator } from '@hono/zod-validator'
import { prisma } from '@dotcms/db'
import { authGuard, requirePermission } from '../middleware/auth'
import { logger } from '../utils/logger'
import { AppError } from '../utils/errors'
import crypto from 'node:crypto'

// ===== 实验数据模型（存储在 SystemConfig） =====

interface ABExperiment {
  id: string
  name: string
  slug: string
  variants: Array<{ id: string; name: string; content: string; weight: number }>
  status: 'draft' | 'running' | 'completed'
  targetPage?: string
  createdAt: string
  endedAt?: string
}

interface ABEvent {
  experimentId: string
  variantId: string
  type: 'view' | 'convert'
  timestamp: number
  visitorId: string
}

// ===== Redis 存储 =====

async function getRedis() {
  try {
    const { getRedisClient } = await import('./cache')
    const redis = getRedisClient()
    if (redis && redis.status === 'ready') return redis
  } catch { /* no-op */ }
  return null
}

const EXP_PREFIX = 'ab:exp:'
const EVENT_PREFIX = 'ab:events:'

// ===== 路由 =====

const createSchema = z.object({
  name: z.string().min(1).max(200),
  slug: z.string().min(1).max(50).regex(/^[a-z0-9-]+$/),
  variants: z.array(z.object({
    name: z.string().min(1),
    content: z.string(),
    weight: z.number().min(0).max(100).default(50),
  })).min(2).max(4),
  targetPage: z.string().optional(),
})

const recordSchema = z.object({
  experimentSlug: z.string(),
  variantId: z.string(),
  type: z.enum(['view', 'convert']),
  visitorId: z.string().optional(),
})

export const abTestRoutes = new Hono()
  // 实验列表
  .get('/', authGuard, requirePermission('config:manage'), async (c) => {
    const redis = await getRedis()
    if (!redis) return c.json({ code: 200, data: { items: [], total: 0 } })

    const keys = await redis.keys(`${EXP_PREFIX}*`)
    const experiments: ABExperiment[] = []

    for (const key of keys) {
      const raw = await redis.get(key)
      if (raw) experiments.push(JSON.parse(raw))
    }

    return c.json({ code: 200, data: { items: experiments.sort((a, b) => b.createdAt.localeCompare(a.createdAt)), total: experiments.length } })
  })

  // 创建实验
  .post('/', authGuard, requirePermission('config:manage'), zValidator('json', createSchema), async (c) => {
    const redis = await getRedis()
    if (!redis) throw AppError.internal('A/B 测试需要 Redis')

    const body = c.req.valid('json')

    const existing = await redis.get(`${EXP_PREFIX}${body.slug}`)
    if (existing) throw AppError.conflict('实验标识已存在')

    const experiment: ABExperiment = {
      id: crypto.randomUUID(),
      name: body.name,
      slug: body.slug,
      variants: body.variants.map((v, i) => ({
        id: `v${i + 1}`,
        name: v.name,
        content: v.content,
        weight: v.weight,
      })),
      status: 'draft',
      targetPage: body.targetPage,
      createdAt: new Date().toISOString(),
    }

    await redis.set(`${EXP_PREFIX}${body.slug}`, JSON.stringify(experiment))
    logger.info(`[ABTest] 创建实验: ${body.name} (${body.slug})`)
    return c.json({ code: 201, message: '实验创建成功', data: experiment })
  })

  // 启动实验
  .post('/:slug/start', authGuard, requirePermission('config:manage'), async (c) => {
    const redis = await getRedis()
    if (!redis) throw AppError.internal('Redis 不可用')

    const slug = c.req.param('slug')
    const raw = await redis.get(`${EXP_PREFIX}${slug}`)
    if (!raw) throw AppError.notFound('实验不存在')

    const exp: ABExperiment = JSON.parse(raw)
    exp.status = 'running'
    await redis.set(`${EXP_PREFIX}${slug}`, JSON.stringify(exp))

    return c.json({ code: 200, message: '实验已启动' })
  })

  // 结束实验
  .post('/:slug/stop', authGuard, requirePermission('config:manage'), async (c) => {
    const redis = await getRedis()
    if (!redis) throw AppError.internal('Redis 不可用')

    const slug = c.req.param('slug')
    const raw = await redis.get(`${EXP_PREFIX}${slug}`)
    if (!raw) throw AppError.notFound('实验不存在')

    const exp: ABExperiment = JSON.parse(raw)
    exp.status = 'completed'
    exp.endedAt = new Date().toISOString()
    await redis.set(`${EXP_PREFIX}${slug}`, JSON.stringify(exp))

    return c.json({ code: 200, message: '实验已结束' })
  })

  // 前端获取变体（随机分配）
  .get('/variant/:slug', async (c) => {
    const redis = await getRedis()
    if (!redis) return c.json({ code: 404, message: 'A/B 测试不可用' }, 404)

    const slug = c.req.param('slug')
    const raw = await redis.get(`${EXP_PREFIX}${slug}`)
    if (!raw) return c.json({ code: 404, message: '实验不存在' }, 404)

    const exp: ABExperiment = JSON.parse(raw)
    if (exp.status !== 'running') return c.json({ code: 200, data: { variant: exp.variants[0], experimentStatus: exp.status } })

    // 加权随机选择
    const totalWeight = exp.variants.reduce((s, v) => s + v.weight, 0)
    let rand = Math.random() * totalWeight
    let selected = exp.variants[0]
    for (const v of exp.variants) {
      rand -= v.weight
      if (rand <= 0) { selected = v; break }
    }

    return c.json({ code: 200, data: { variant: selected, experimentStatus: exp.status } })
  })

  // 记录事件
  .post('/event', zValidator('json', recordSchema), async (c) => {
    const redis = await getRedis()
    if (!redis) return c.json({ code: 200 })

    const { experimentSlug, variantId, type, visitorId } = c.req.valid('json')
    const event: ABEvent = {
      experimentId: experimentSlug,
      variantId,
      type,
      timestamp: Date.now(),
      visitorId: visitorId || crypto.randomUUID().slice(0, 8),
    }

    await redis.lpush(`${EVENT_PREFIX}${experimentSlug}`, JSON.stringify(event))
    return c.json({ code: 200 })
  })

  // 查看结果
  .get('/:slug/results', authGuard, requirePermission('config:manage'), async (c) => {
    const redis = await getRedis()
    if (!redis) throw AppError.internal('Redis 不可用')

    const slug = c.req.param('slug')
    const raw = await redis.get(`${EXP_PREFIX}${slug}`)
    if (!raw) throw AppError.notFound('实验不存在')

    const exp: ABExperiment = JSON.parse(raw)
    const eventsRaw = await redis.lrange(`${EVENT_PREFIX}${slug}`, 0, -1)
    const events: ABEvent[] = eventsRaw.map(e => JSON.parse(e))

    const results = exp.variants.map(v => {
      const views = events.filter(e => e.variantId === v.id && e.type === 'view').length
      const converts = events.filter(e => e.variantId === v.id && e.type === 'convert').length
      return {
        variant: v.name,
        variantId: v.id,
        views,
        converts,
        conversionRate: views > 0 ? ((converts / views) * 100).toFixed(2) + '%' : '0%',
      }
    })

    return c.json({ code: 200, data: { experiment: exp, results } })
  })

  // 删除实验
  .delete('/:slug', authGuard, requirePermission('config:manage'), async (c) => {
    const redis = await getRedis()
    if (!redis) throw AppError.internal('Redis 不可用')

    const slug = c.req.param('slug')
    await redis.del(`${EXP_PREFIX}${slug}`)
    await redis.del(`${EVENT_PREFIX}${slug}`)

    return c.json({ code: 200, message: '实验已删除' })
  })
