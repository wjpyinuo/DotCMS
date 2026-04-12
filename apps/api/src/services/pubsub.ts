import { errorMessage } from '../utils/errors'
/**
 * Redis Pub/Sub — 跨实例消息广播
 *
 * 用途：
 *   - WebSocket 消息跨实例广播（用户 A 在实例 1，用户 B 在实例 2）
 *   - 缓存失效事件跨实例通知
 *   - 分布式锁/Leader 选举
 *
 * 使用方式：
 *   import { pubsub } from './pubsub'
 *   pubsub.subscribe('ws:broadcast', (msg) => { ... })
 *   pubsub.publish('ws:broadcast', { type: 'notify', ... })
 */
import { logger } from '../utils/logger'

type MessageHandler = (data: Record<string, unknown>) => void

const CHANNELS = {
  WS_BROADCAST: 'dotcms:ws:broadcast',
  WS_USER: 'dotcms:ws:user:', // + userId
  CACHE_INVALIDATE: 'dotcms:cache:invalidate',
} as const

interface PubSubMessage {
  channel: string
  data: Record<string, unknown>
  instanceId: string
  timestamp: number
}

class RedisPubSub {
  private pub: unknown = null
  private sub: unknown = null
  private handlers = new Map<string, Set<MessageHandler>>()
  private instanceId: string
  private connected = false

  constructor() {
    this.instanceId = `${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  }

  /**
   * 初始化 Redis pub/sub 连接
   * 无 Redis 时降级为单实例模式（所有消息本地处理）
   */
  async init(redisUrl?: string): Promise<void> {
    if (!redisUrl) {
      logger.info('[PubSub] 未配置 REDIS_URL，单实例模式')
      return
    }

    try {
      const { default: IORedis } = await import('ioredis')

      // Publisher 和 Subscriber 必须是独立连接
      this.pub = new IORedis(redisUrl, { maxRetriesPerRequest: 3, enableReadyCheck: true })
      this.sub = new IORedis(redisUrl, { maxRetriesPerRequest: 3, enableReadyCheck: true })

      const subClient = this.sub as {
        subscribe(...channels: string[]): Promise<void>
        on(event: string, cb: (channel: string, message: string) => void): void
      }
      const pubClient = this.pub as {
        publish(channel: string, message: string): Promise<number>
      }

      // 订阅所有已注册的频道
      subClient.on('message', (channel: string, raw: string) => {
        try {
          const msg: PubSubMessage = JSON.parse(raw)
          // 忽略自己发出的消息（避免重复处理）
          if (msg.instanceId === this.instanceId) return
          this.dispatchLocal(channel, msg.data)
        } catch (err) {
          logger.error(`[PubSub] 消息解析失败: ${errorMessage(err)}`)
        }
      })

      this.connected = true
      logger.info(`[PubSub] 已连接 Redis（实例: ${this.instanceId}）`)
    } catch (err) {
      logger.warn('[PubSub] Redis 连接失败，降级为单实例模式:', err)
    }
  }

  /**
   * 发布消息（所有实例 + 本地都会收到）
   */
  async publish(channel: string, data: Record<string, unknown>): Promise<void> {
    const msg: PubSubMessage = {
      channel,
      data,
      instanceId: this.instanceId,
      timestamp: Date.now(),
    }

    // 本地立即处理
    this.dispatchLocal(channel, data)

    // Redis 广播给其他实例
    if (this.connected && this.pub) {
      try {
        await (this.pub as { publish(ch: string, msg: string): Promise<number> }).publish(channel, JSON.stringify(msg))
      } catch (err) {
        logger.error(`[PubSub] 发布失败: ${errorMessage(err)}`)
      }
    }
  }

  /**
   * 订阅频道
   */
  async subscribe(channel: string, handler: MessageHandler): Promise<void> {
    if (!this.handlers.has(channel)) {
      this.handlers.set(channel, new Set())

      // 如果 Redis 已连接，订阅该频道
      if (this.connected && this.sub) {
        try {
          await (this.sub as { subscribe(...ch: string[]): Promise<void> }).subscribe(channel)
        } catch (err) {
          logger.error(`[PubSub] 订阅失败 ${channel}: ${errorMessage(err)}`)
        }
      }
    }
    this.handlers.get(channel)?.add(handler)
  }

  /**
   * 取消订阅
   */
  async unsubscribe(channel: string, handler?: MessageHandler): Promise<void> {
    const handlers = this.handlers.get(channel)
    if (!handlers) return

    if (handler) {
      handlers.delete(handler)
      if (handlers.size === 0) this.handlers.delete(channel)
    } else {
      this.handlers.delete(channel)
    }

    // 如果没有本地监听者了，取消 Redis 订阅
    if (!this.handlers.has(channel) && this.connected && this.sub) {
      try {
        await (this.sub as { unsubscribe(...ch: string[]): Promise<void> }).unsubscribe(channel)
      } catch {
        /* ignore */
      }
    }
  }

  /**
   * 本地分发（不经过 Redis）
   */
  private dispatchLocal(channel: string, data: Record<string, unknown>): void {
    const handlers = this.handlers.get(channel)
    if (!handlers) return
    for (const handler of handlers) {
      try {
        handler(data)
      } catch (err) {
        logger.error(`[PubSub] Handler 错误 ${channel}: ${errorMessage(err)}`)
      }
    }
  }

  /**
   * 向指定用户发布（跨实例推送）
   */
  async publishToUser(userId: string, data: Record<string, unknown>): Promise<void> {
    await this.publish(`${CHANNELS.WS_USER}${userId}`, data)
  }

  /**
   * 订阅指定用户的消息
   */
  async subscribeUser(userId: string, handler: MessageHandler): Promise<void> {
    await this.subscribe(`${CHANNELS.WS_USER}${userId}`, handler)
  }

  /**
   * 优雅关闭
   */
  async close(): Promise<void> {
    if (this.pub) {
      try {
        await (this.pub as { quit(): Promise<string> }).quit()
      } catch {
        /* ignore */
      }
    }
    if (this.sub) {
      try {
        await (this.sub as { quit(): Promise<string> }).quit()
      } catch {
        /* ignore */
      }
    }
    this.connected = false
    this.handlers.clear()
  }

  get isConnected() {
    return this.connected
  }
  get currentInstanceId() {
    return this.instanceId
  }
}

export const pubsub = new RedisPubSub()
export { CHANNELS }
