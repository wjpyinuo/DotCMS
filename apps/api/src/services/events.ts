/**
 * 事件总线 — 生命周期钩子
 */
import { logger } from '../utils/logger'

type EventHandler = (data: any, ctx?: any) => Promise<any>

interface HookEntry { id: string; handler: EventHandler; priority: number }

class EventBus {
  private listeners = new Map<string, HookEntry[]>()
  private onceListeners = new Map<string, HookEntry[]>()

  on(event: string, id: string, handler: EventHandler, priority = 10) {
    if (!this.listeners.has(event)) this.listeners.set(event, [])
    this.listeners.get(event)!.push({ id, handler, priority })
    this.listeners.get(event)!.sort((a, b) => a.priority - b.priority)
  }

  once(event: string, id: string, handler: EventHandler, priority = 10) {
    if (!this.onceListeners.has(event)) this.onceListeners.set(event, [])
    this.onceListeners.get(event)!.push({ id, handler, priority })
  }

  off(event: string, id: string) {
    const hooks = this.listeners.get(event)
    if (hooks) this.listeners.set(event, hooks.filter(h => h.id !== id))
  }

  async emit(event: string, data: any, ctx?: any) {
    let result = { ...data }

    // 持久监听器
    for (const { handler } of this.listeners.get(event) ?? []) {
      try {
        const modified = await handler(result, ctx)
        if (modified && typeof modified === 'object') result = { ...result, ...modified }
      } catch (err) {
        logger.error(`[Event] 钩子执行失败: ${event}`, err)
      }
    }

    // 一次性监听器
    const onceHooks = this.onceListeners.get(event)
    if (onceHooks) {
      for (const { handler } of onceHooks) {
        try {
          const modified = await handler(result, ctx)
          if (modified && typeof modified === 'object') result = { ...result, ...modified }
        } catch (err) {
          logger.error(`[Event] once 钩子失败: ${event}`, err)
        }
      }
      this.onceListeners.delete(event)
    }

    return result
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
}
