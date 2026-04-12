/**
 * 滑动窗口限流中间件
 *
 * 生产环境自动使用 Redis（支持多实例），无 Redis 时降级到内存 Map。
 * 内存模式仅适用于单实例部署。
 *
 * 安全增强：
 *   - X-Forwarded-For 只取第一个 IP（客户端真实 IP）
 *   - 支持 TRUST_PROXY 环境变量配置可信代理数量
 *   - 结合 IP + User-Agent 做 key，减少误伤
 */
import type { Context, Next } from 'hono'
import { AppError } from '../utils/errors'
import { logger } from '../utils/logger'
import { getRedisClient, type RedisClient } from '../services/cache'

interface RateLimitOptions {
  windowMs: number
  max: number
  keyGenerator?: (c: Context) => string
  prefix?: string
}

// ---- 内存存储（降级方案） ----

interface MemoryEntry {
  count: number
  resetAt: number
}

const memoryStore = new Map<string, MemoryEntry>()

// 定期清理过期条目
const cleanupTimer = setInterval(() => {
  const now = Date.now()
  for (const [key, val] of memoryStore) {
    if (now > val.resetAt) memoryStore.delete(key)
  }
}, 60_000)
cleanupTimer.unref()

// ---- IP 提取（防伪造） ----

/**
 * 从请求中提取真实客户端 IP
 *
 * 安全策略：
 * 1. TRUST_PROXY=1 时信任 X-Forwarded-For 的第一个 IP
 * 2. TRUST_PROXY=0（默认）时忽略代理头，仅用连接信息
 * 3. 兜底使用 'unknown'
 */
function getClientIp(c: Context): string {
  const trustProxy = process.env.TRUST_PROXY === '1'

  if (trustProxy) {
    // 只取 X-Forwarded-For 最左边的 IP（客户端真实 IP）
    const forwarded = c.req.header('x-forwarded-for')
    if (forwarded) {
      const firstIp = forwarded.split(',')[0].trim()
      // 基本格式校验
      if (/^[\d.:a-fA-F]+$/.test(firstIp)) {
        return firstIp
      }
    }
    // X-Real-IP 作为备选
    const realIp = c.req.header('x-real-ip')
    if (realIp && /^[\d.:a-fA-F]+$/.test(realIp)) {
      return realIp
    }
  }

  // Cloudflare 环境（优先级低于信任代理）
  const cfIp = c.req.header('cf-connecting-ip')
  if (cfIp && /^[\d.:a-fA-F]+$/.test(cfIp)) {
    return cfIp
  }

  return 'unknown'
}

// ---- 通用 Key 生成 ----

/**
 * 默认 key 生成器：认证用户用 userId:IP，匿名用户用 IP:UA
 *
 * 安全策略：
 * - 认证用户：`userId:ip` — 同一用户的所有请求独立计数
 * - 匿名用户：`ip:uaHash` — 防止同一 NAT 下误伤
 * - UA 取哈希前 16 位，避免过长 key
 */
function defaultKeyGenerator(c: Context): string {
  const ip = getClientIp(c)

  // 尝试从 Context 获取已认证的用户 ID
  try {
    const user = c.get('user')
    if (user?.id) {
      return `uid:${user.id}:${ip}`
    }
  } catch {
    /* 未认证，降级 */
  }

  const ua = c.req.header('user-agent') || ''
  // UA 哈希取前 16 字符做区分
  const uaHash = Buffer.from(ua).toString('base64').slice(0, 16)
  return `anon:${ip}:${uaHash}`
}

// ---- Redis 获取 ----

function getRedis(): RedisClient | null {
  try {
    const redis = getRedisClient()
    if (redis && redis.status === 'ready') return redis
  } catch {
    /* Redis 未初始化或不可用 */
  }
  return null
}

// ---- 主函数 ----

export function rateLimiter(opts: RateLimitOptions = { windowMs: 15 * 60 * 1000, max: 200 }) {
  const prefix = opts.prefix || 'rl'
  const keyGen = opts.keyGenerator || defaultKeyGenerator
  const windowSec = Math.ceil(opts.windowMs / 1000)

  return async (c: Context, next: Next) => {
    const key = keyGen(c)
    const redisKey = `${prefix}:${key}`

    const redis = getRedis()

    if (redis) {
      try {
        const count = await redis.incr(redisKey)
        if (count === 1) {
          await redis.expire(redisKey, windowSec)
        }
        const ttl = await redis.ttl(redisKey)
        const remaining = Math.max(0, opts.max - count)

        c.header('X-RateLimit-Limit', String(opts.max))
        c.header('X-RateLimit-Remaining', String(remaining))

        if (count > opts.max) {
          c.header('Retry-After', String(ttl > 0 ? ttl : windowSec))
          throw AppError.tooManyRequests()
        }

        return next()
      } catch (err) {
        if (err instanceof AppError) throw err
        logger.warn('[RateLimit] Redis 错误:', err)
        if (process.env.NODE_ENV === 'production') {
          throw AppError.internal('Rate limiter 需要 Redis（生产环境不允许内存降级）')
        }
      }
    }

    // 内存模式：仅开发环境允许
    if (process.env.NODE_ENV === 'production') {
      throw AppError.internal('Rate limiter 需要 Redis 连接（生产环境不支持内存降级）')
    }
    const now = Date.now()
    const entry = memoryStore.get(redisKey)

    if (!entry || now > entry.resetAt) {
      memoryStore.set(redisKey, { count: 1, resetAt: now + opts.windowMs })
      c.header('X-RateLimit-Limit', String(opts.max))
      c.header('X-RateLimit-Remaining', String(opts.max - 1))
      return next()
    }

    entry.count++
    if (entry.count > opts.max) {
      c.header('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)))
      throw AppError.tooManyRequests()
    }

    c.header('X-RateLimit-Limit', String(opts.max))
    c.header('X-RateLimit-Remaining', String(opts.max - entry.count))
    await next()
  }
}

/**
 * 租户级限流 — 防止单个租户耗尽共享资源
 * 按 tenantId 分桶，每租户每分钟最多 N 次请求
 *
 * 与全局 rateLimiter 叠加使用：
 *   - 全局限流：防止单 IP 攻击
 *   - 租户限流：防止租户间互相影响
 */
export function tenantRateLimiter(maxPerMinute = 200) {
  return rateLimiter({
    windowMs: 60 * 1000,
    max: maxPerMinute,
    prefix: 'tenant',
    keyGenerator: (c: Context) => {
      const tenantId = c.get('tenantId' as never as string) || 'default'
      return `tenant:${tenantId}`
    },
  })
}

/**
 * 严格限流 — 登录/注册/安装等敏感接口
 * 15 分钟内最多 15 次请求（仅按 IP，因为这些接口没有 userId）
 */
export function strictRateLimiter() {
  return rateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 15,
    prefix: 'strict',
    keyGenerator: (c: Context) => {
      const ip = getClientIp(c)
      return `ip:${ip}`
    },
  })
}

/**
 * 用户级限流 — 已认证接口
 * 每用户每分钟最多 N 次请求
 */
export function userRateLimiter(maxPerMinute = 60) {
  return rateLimiter({
    windowMs: 60 * 1000,
    max: maxPerMinute,
    prefix: 'user',
  })
}
