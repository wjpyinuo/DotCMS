/**
 * 账户锁定服务 — 防暴力破解
 *
 * 策略：
 *   - 同一用户名连续失败 5 次 → 锁定 30 分钟
 *   - 同一 IP 连续失败 10 次 → 锁定 15 分钟（防撞库）
 *   - 登录成功后清零计数器
 *
 * 存储：优先 Redis（支持多实例），降级到内存 Map（仅开发环境）
 */
import { logger } from '../utils/logger'

const MAX_USERNAME_ATTEMPTS = 5
const MAX_IP_ATTEMPTS = 10
const USERNAME_LOCKOUT_SEC = 30 * 60 // 30 分钟
const IP_LOCKOUT_SEC = 15 * 60 // 15 分钟

// ---- 内存降级 ----
interface MemoryEntry {
  count: number
  lockedUntil: number
}
const memoryStore = new Map<string, MemoryEntry>()

function getRedis() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getRedisClient } = require('./cache')
    const redis = getRedisClient()
    if (redis && redis.status === 'ready') return redis
  } catch {
    /* not available */
  }
  return null
}

// ==================== 用户名级锁定 ====================

export async function recordFailedAttempt(username: string): Promise<{ locked: boolean; remainingSeconds: number }> {
  const key = `lockout:user:${username}`
  const redis = getRedis()

  if (redis) {
    const count = await redis.incr(key)
    if (count === 1) {
      await redis.expire(key, USERNAME_LOCKOUT_SEC)
    }
    if (count >= MAX_USERNAME_ATTEMPTS) {
      const ttl = await redis.ttl(key)
      logger.warn(`[Lockout] 用户 ${username} 已被锁定 ${USERNAME_LOCKOUT_SEC / 60} 分钟（失败 ${count} 次）`)
      return { locked: true, remainingSeconds: ttl > 0 ? ttl : USERNAME_LOCKOUT_SEC }
    }
    return { locked: false, remainingSeconds: 0 }
  }

  // 内存降级
  const now = Date.now()
  const entry = memoryStore.get(key) || { count: 0, lockedUntil: 0 }
  if (now < entry.lockedUntil) {
    return { locked: true, remainingSeconds: Math.ceil((entry.lockedUntil - now) / 1000) }
  }
  entry.count++
  if (entry.count >= MAX_USERNAME_ATTEMPTS) {
    entry.lockedUntil = now + USERNAME_LOCKOUT_SEC * 1000
    logger.warn(`[Lockout] 用户 ${username} 已被锁定（内存模式）`)
  }
  memoryStore.set(key, entry)
  return {
    locked: entry.count >= MAX_USERNAME_ATTEMPTS,
    remainingSeconds: entry.count >= MAX_USERNAME_ATTEMPTS ? USERNAME_LOCKOUT_SEC : 0,
  }
}

export async function isAccountLocked(username: string): Promise<{ locked: boolean; remainingSeconds: number }> {
  const key = `lockout:user:${username}`
  const redis = getRedis()

  if (redis) {
    const count = await redis.get(key)
    if (count && Number(count) >= MAX_USERNAME_ATTEMPTS) {
      const ttl = await redis.ttl(key)
      return { locked: true, remainingSeconds: ttl > 0 ? ttl : 0 }
    }
    return { locked: false, remainingSeconds: 0 }
  }

  const entry = memoryStore.get(key)
  if (entry && Date.now() < entry.lockedUntil) {
    return { locked: true, remainingSeconds: Math.ceil((entry.lockedUntil - Date.now()) / 1000) }
  }
  return { locked: false, remainingSeconds: 0 }
}

export async function clearFailedAttempts(username: string): Promise<void> {
  const key = `lockout:user:${username}`
  const redis = getRedis()
  if (redis) {
    await redis.del(key)
  } else {
    memoryStore.delete(key)
  }
}

// ==================== IP 级锁定 ====================

export async function recordIpFailure(ip: string): Promise<{ locked: boolean; remainingSeconds: number }> {
  const key = `lockout:ip:${ip}`
  const redis = getRedis()

  if (redis) {
    const count = await redis.incr(key)
    if (count === 1) {
      await redis.expire(key, IP_LOCKOUT_SEC)
    }
    if (count >= MAX_IP_ATTEMPTS) {
      const ttl = await redis.ttl(key)
      logger.warn(`[Lockout] IP ${ip} 已被锁定 ${IP_LOCKOUT_SEC / 60} 分钟（失败 ${count} 次）`)
      return { locked: true, remainingSeconds: ttl > 0 ? ttl : IP_LOCKOUT_SEC }
    }
    return { locked: false, remainingSeconds: 0 }
  }

  const now = Date.now()
  const entry = memoryStore.get(key) || { count: 0, lockedUntil: 0 }
  if (now < entry.lockedUntil) {
    return { locked: true, remainingSeconds: Math.ceil((entry.lockedUntil - now) / 1000) }
  }
  entry.count++
  if (entry.count >= MAX_IP_ATTEMPTS) {
    entry.lockedUntil = now + IP_LOCKOUT_SEC * 1000
  }
  memoryStore.set(key, entry)
  return {
    locked: entry.count >= MAX_IP_ATTEMPTS,
    remainingSeconds: entry.count >= MAX_IP_ATTEMPTS ? IP_LOCKOUT_SEC : 0,
  }
}

export async function isIpLocked(ip: string): Promise<{ locked: boolean; remainingSeconds: number }> {
  const key = `lockout:ip:${ip}`
  const redis = getRedis()

  if (redis) {
    const count = await redis.get(key)
    if (count && Number(count) >= MAX_IP_ATTEMPTS) {
      const ttl = await redis.ttl(key)
      return { locked: true, remainingSeconds: ttl > 0 ? ttl : 0 }
    }
    return { locked: false, remainingSeconds: 0 }
  }

  const entry = memoryStore.get(key)
  if (entry && Date.now() < entry.lockedUntil) {
    return { locked: true, remainingSeconds: Math.ceil((entry.lockedUntil - Date.now()) / 1000) }
  }
  return { locked: false, remainingSeconds: 0 }
}
