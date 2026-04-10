/**
 * Redis Pub/Sub 多实例消息同步
 *
 * 解决 WebSocket 多实例部署时消息不互通的问题：
 * - 实例启动时订阅 Redis 频道
 * - 广播消息通过 Redis Pub/Sub 分发到所有实例
 * - 支持频道级广播和用户级推送
 * - 自动重连 + 连接状态管理
 */
import { logger } from '../utils/logger'

type MessageHandler = (data: Record<string, unknown>) => void

interface PubSubMessage {
  type: 'broadcast' | 'user' | 'all'
  channel?: string
  userId?: string
  data: unknown
  sourceInstanceId: string
}

class RedisPubSub {
  private pubClient: unknown = null
  private subClient: unknown = null
  private instanceId: string
  private handlers = new Map<string, Set<MessageHandler>>()
  private connected = false

  constructor() {
    this.instanceId = `inst-${process.pid}-${Date.now().toString(36)}`
  }

  async connect() {
    const redisUrl = process.env.REDIS_URL
    if (!redisUrl) {
      logger.warn('[PubSub] REDIS_URL 未配置，多实例同步不可用')
      return
    }

    try {
      const Redis = (await import('ioredis')).default
      this.pubClient = new Redis(redisUrl, { maxRetriesPerRequest: 3 })
      this.subClient = new Redis(redisUrl, { maxRetriesPerRequest: 3 })

      const sub = this.subClient as InstanceType<typeof Redis>
      const pub = this.pubClient as InstanceType<typeof Redis>

      // 订阅内部频道
      await sub.subscribe('dotcms:ws:broadcast', 'dotcms:ws:user', 'dotcms:ws:all')

      sub.on('message', (channel: string, message: string) => {
        try {
          const msg: PubSubMessage = JSON.parse(message)
          // 忽略自己发的消息
          if (msg.sourceInstanceId === this.instanceId) return
          this.dispatchMessage(msg)
        } catch (err) {
          logger.error(`[PubSub] 消息解析失败: ${(err as Error).message}`)
        }
      })

      sub.on('error', (err: Error) => {
        logger.error(`[PubSub] 订阅连接错误: ${err.message}`)
        this.connected = false
      })

      sub.on('connect', () => {
        this.connected = true
        logger.info('[PubSub] Redis Pub/Sub 已连接')
      })

      // pub 客户端错误处理
      pub.on('error', (err: Error) => {
        logger.error(`[PubSub] 发布连接错误: ${err.message}`)
      })

      this.connected = true
      logger.info(`[PubSub] 多实例同步已启动 (instance: ${this.instanceId})`)
    } catch (err) {
      logger.error(`[PubSub] 连接失败: ${(err as Error).message}`)
    }
  }

  private dispatchMessage(msg: PubSubMessage) {
    switch (msg.type) {
      case 'broadcast':
        if (msg.channel) {
          const handlers = this.handlers.get(`channel:${msg.channel}`)
          if (handlers) handlers.forEach(h => h(msg.data as Record<string, unknown>))
        }
        break
      case 'user':
        if (msg.userId) {
          const handlers = this.handlers.get(`user:${msg.userId}`)
          if (handlers) handlers.forEach(h => h(msg.data as Record<string, unknown>))
        }
        break
      case 'all':
        const allHandlers = this.handlers.get('all')
        if (allHandlers) allHandlers.forEach(h => h(msg.data as Record<string, unknown>))
        break
    }
  }

  /**
   * 注册消息处理器
   */
  on(key: string, handler: MessageHandler) {
    if (!this.handlers.has(key)) this.handlers.set(key, new Set())
    this.handlers.get(key)!.add(handler)
  }

  /**
   * 广播到频道（通过 Redis 分发到所有实例）
   */
  async broadcast(channel: string, data: unknown) {
    if (!this.connected || !this.pubClient) return
    const msg: PubSubMessage = { type: 'broadcast', channel, data, sourceInstanceId: this.instanceId }
    const pub = this.pubClient as { publish(channel: string, message: string): Promise<number> }
    await pub.publish('dotcms:ws:broadcast', JSON.stringify(msg))
  }

  /**
   * 推送给指定用户（通过 Redis 分发到所有实例）
   */
  async sendToUser(userId: string, data: unknown) {
    if (!this.connected || !this.pubClient) return
    const msg: PubSubMessage = { type: 'user', userId, data, sourceInstanceId: this.instanceId }
    const pub = this.pubClient as { publish(channel: string, message: string): Promise<number> }
    await pub.publish('dotcms:ws:user', JSON.stringify(msg))
  }

  /**
   * 全局广播
   */
  async broadcastAll(data: unknown) {
    if (!this.connected || !this.pubClient) return
    const msg: PubSubMessage = { type: 'all', data, sourceInstanceId: this.instanceId }
    const pub = this.pubClient as { publish(channel: string, message: string): Promise<number> }
    await pub.publish('dotcms:ws:all', JSON.stringify(msg))
  }

  async disconnect() {
    if (this.subClient) await (this.subClient as { quit(): Promise<void> }).quit()
    if (this.pubClient) await (this.pubClient as { quit(): Promise<void> }).quit()
    this.connected = false
    logger.info('[PubSub] 已断开')
  }

  get isConnected() { return this.connected }
  get id() { return this.instanceId }
}

export const pubsub = new RedisPubSub()
