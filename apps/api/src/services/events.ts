/**
 * 事件总线 — 生命周期钩子
 *
 * 改进：
 *   - 错误隔离：每个监听器独立 try/catch，失败不影响后续
 *   - 失败计数：连续失败 N 次的监听器自动禁用
 *   - once 监听器也按 priority 排序
 *   - emit 返回执行结果摘要
 *   - 关键事件可选 Redis 持久化（防止进程重启丢失）
 */
import { logger } from '../utils/logger'

type EventHandler = (data: Record<string, unknown>, ctx?: Record<string, unknown>) => Promise<Record<string, unknown> | void>

interface HookEntry {
  id: string
  handler: EventHandler
  priority: number
  /** 连续失败次数 */
  failures: number
}

interface EmitResult {
  data: Record<string, unknown>
  /** 执行失败的监听器 ID */
  failed: string[]
  /** 被自动禁用的监听器 ID */
  disabled: string[]
}

const MAX_CONSECUTIVE_FAILURES = 5

/** 需要持久化的事件（关键业务事件） */
const PERSISTENT_EVENTS = new Set([
  'article.create', 'article.update', 'article.delete',
  'user.register', 'user.login',
  'system.config_update',
])

const PERSIST_PREFIX = 'event:persistent:'
const PERSIST_TTL = 86400 // 24 小时

async function getRedis() {
  try {
    const { getRedisClient } = await import('./cache')
    const redis = getRedisClient()
    if (redis && redis.status === 'ready') return redis
  } catch { /* not initialized */ }
  return null
}

class EventBus {
  private listeners = new Map<string, HookEntry[]>()
  private onceListeners = new Map<string, HookEntry[]>()

  on(event: string, id: string, handler: EventHandler, priority = 10) {
    if (!this.listeners.has(event)) this.listeners.set(event, [])
    this.listeners.get(event)!.push({ id, handler, priority, failures: 0 })
    this.listeners.get(event)!.sort((a, b) => a.priority - b.priority)
  }

  once(event: string, id: string, handler: EventHandler, priority = 10) {
    if (!this.onceListeners.has(event)) this.onceListeners.set(event, [])
    this.onceListeners.get(event)!.push({ id, handler, priority, failures: 0 })
    // once 监听器也按优先级排序
    this.onceListeners.get(event)!.sort((a, b) => a.priority - b.priority)
  }

  off(event: string, id: string) {
    const hooks = this.listeners.get(event)
    if (hooks) this.listeners.set(event, hooks.filter(h => h.id !== id))
  }

  async emit(event: string, data: Record<string, unknown>, ctx?: Record<string, unknown>): Promise<EmitResult> {
    let result = { ...data }
    const failed: string[] = []
    const disabled: string[] = []

    // 持久化关键事件（异步，不阻塞主流程）
    if (PERSISTENT_EVENTS.has(event)) {
      this.persistEvent(event, data).catch(() => {})
    }

    // 持久监听器
    const hooks = this.listeners.get(event)
    if (hooks) {
      // 反向遍历，支持安全移除
      for (let i = hooks.length - 1; i >= 0; i--) {
        const hook = hooks[i]
        // 连续失败过多 → 自动禁用
        if (hook.failures >= MAX_CONSECUTIVE_FAILURES) {
          hooks.splice(i, 1)
          disabled.push(hook.id)
          logger.warn(`[Event] 监听器 ${hook.id} 连续失败 ${hook.failures} 次，已自动禁用: ${event}`)
          continue
        }

        try {
          const modified = await hook.handler(result, ctx)
          if (modified && typeof modified === 'object') result = { ...result, ...modified }
          hook.failures = 0 // 成功则重置
        } catch (err) {
          hook.failures++
          failed.push(hook.id)
          logger.error(
            `[Event] 监听器 ${hook.id} 执行失败 (${hook.failures}/${MAX_CONSECUTIVE_FAILURES}): ${event}`,
            err,
          )
        }
      }
    }

    // 一次性监听器（已按 priority 排序）
    const onceHooks = this.onceListeners.get(event)
    if (onceHooks) {
      for (const hook of onceHooks) {
        try {
          const modified = await hook.handler(result, ctx)
          if (modified && typeof modified === 'object') result = { ...result, ...modified }
        } catch (err) {
          failed.push(hook.id)
          logger.error(`[Event] once 监听器 ${hook.id} 失败: ${event}`, err)
        }
      }
      this.onceListeners.delete(event)
    }

    return { data: result, failed, disabled }
  }

  /**
   * 持久化事件到 Redis（仅关键事件）
   */
  private async persistEvent(event: string, data: Record<string, unknown>) {
    const redis = await getRedis()
    if (!redis) return
    const record = JSON.stringify({ event, data, timestamp: Date.now() })
    await redis.lpush(`${PERSIST_PREFIX}${event}`, record)
    await redis.ltrim(`${PERSIST_PREFIX}${event}`, 0, 99) // 保留最近 100 条
    await redis.expire(`${PERSIST_PREFIX}${event}`, PERSIST_TTL)
  }

  /**
   * 从 Redis 恢复未处理的关键事件（进程重启后调用）
   */
  async recoverPersistentEvents(): Promise<Array<{ event: string; data: Record<string, unknown>; timestamp: number }>> {
    const redis = await getRedis()
    if (!redis) return []
    const recovered: Array<{ event: string; data: Record<string, unknown>; timestamp: number }> = []
    for (const event of PERSISTENT_EVENTS) {
      const records = await redis.lrange(`${PERSIST_PREFIX}${event}`, 0, -1)
      for (const raw of records) {
        try {
          recovered.push(JSON.parse(raw))
        } catch { /* skip corrupt */ }
      }
      // 清除已恢复的事件
      await redis.del(`${PERSIST_PREFIX}${event}`)
    }
    if (recovered.length > 0) {
      logger.info(`[Event] 从 Redis 恢复 ${recovered.length} 条持久化事件`)
    }
    return recovered
  }

  getEventInfo() {
    const info: { event: string; handlers: string[] }[] = []
    for (const [event, hooks] of this.listeners) {
      info.push({ event, handlers: hooks.map(h => h.id) })
    }
    return info
  }
}

export const eventBus = new EventBus()

// 常用事件名
export const HookEvents = {
  ARTICLE_CREATE: 'article.create',
  ARTICLE_UPDATE: 'article.update',
  ARTICLE_DELETE: 'article.delete',
  USER_REGISTER: 'user.register',
  USER_LOGIN: 'user.login',
  COMMENT_CREATE: 'comment.create',
  INQUIRY_CREATE: 'inquiry.create',
  FORM_SUBMIT: 'form.submit',
  MEMBER_POINTS_CHANGE: 'member.points_change',
  SYSTEM_CONFIG_UPDATE: 'system.config_update',
} as const
