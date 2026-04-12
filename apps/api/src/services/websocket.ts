/**
 * WebSocket 服务 — 实时消息推送
 *
 * 安全增强：
 *   - JWT 不再放在 URL query 中（避免日志/浏览器历史泄露）
 *   - 认证通过首条消息完成（5 秒超时）
 *   - 未认证的连接不注册到客户端列表
 */
import { AppError } from '../utils/errors'
import type { JwtPayload } from '../middleware/auth'
import { WebSocketServer as WSS, WebSocket } from 'ws'
import type { IncomingMessage } from 'node:http'
import jwt from 'jsonwebtoken'
import { logger } from '../utils/logger'
import { pubsub, CHANNELS } from './pubsub'

const AUTH_TIMEOUT_MS = 5000

interface WSClient {
  ws: WebSocket
  userId?: string
  username?: string
  roleId?: string
  channels: Set<string>
  authenticated: boolean
}

/** 公开频道 — 任何已认证用户可订阅 */
const PUBLIC_CHANNELS = new Set(['system', 'comments'])

/** 频道权限映射 — 需要特定权限前缀才能订阅 */
const CHANNEL_PERMISSIONS: Record<string, string> = {
  admin: 'config:*',
  orders: 'order:*',
  payments: 'payment:*',
}

class WebSocketService {
  private wss: WSS | null = null
  /** 仅存储已认证的客户端 */
  private clients = new Map<WebSocket, WSClient>()

  init(server: import('node:http').Server) {
    this.wss = new WSS({ server, path: '/ws' })
    this.wss.on('connection', (ws, req) => this.handleConnection(ws, req))

    // 跨实例：订阅 Redis 广播频道
    this.initCrossInstance()
  }

  /**
   * 初始化跨实例消息接收
   * 其他实例广播的消息通过 Redis Pub/Sub 到达本实例
   */
  private async initCrossInstance() {
    await pubsub.init(process.env.REDIS_URL)

    // 接收全局广播
    await pubsub.subscribe(CHANNELS.WS_BROADCAST, (data) => {
      const { channel, payload } = data as { channel?: string; payload: unknown }
      if (channel) {
        this.broadcastLocal(channel as string, payload)
      } else {
        this.broadcastAllLocal(payload)
      }
    })

    // 接收用户级推送
    // 动态订阅：当用户连接时订阅，断开时取消
    logger.info(`[WS] 跨实例 Pub/Sub 已就绪（实例: ${pubsub.currentInstanceId}）`)
  }

  /**
   * 用户上线时订阅其跨实例频道
   */
  private async subscribeUserChannel(userId: string) {
    await pubsub.subscribeUser(userId, (data) => {
      this.sendToUserLocal(userId, (data as { payload: unknown }).payload)
    })
  }

  /**
   * 用户离线时检查是否还有本地连接，否则取消订阅
   */
  private async unsubscribeUserChannel(userId: string) {
    const hasLocalClients = [...this.clients.values()].some((c) => c.userId === userId && c.authenticated)
    if (!hasLocalClients) {
      await pubsub.unsubscribe(`dotcms:ws:user:${userId}`)
    }
  }

  private handleConnection(ws: WebSocket, _req: IncomingMessage) {
    // 新连接：未认证状态
    const client: WSClient = {
      ws,
      channels: new Set(['system']),
      authenticated: false,
    }

    // 认证超时：5 秒内未发送 auth 消息则断开
    const authTimer = setTimeout(() => {
      if (!client.authenticated) {
        ws.send(JSON.stringify({ type: 'error', message: '认证超时，请发送 auth 消息' }))
        ws.close(4002, 'Auth timeout')
      }
    }, AUTH_TIMEOUT_MS)

    // 首条消息必须是 auth（或在超时前完成认证）
    let authDone = false

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString())

        if (!authDone) {
          // 认证阶段：首条消息必须是 auth
          if (msg.type === 'auth') {
            authDone = true
            clearTimeout(authTimer)
            this.handleAuth(client, msg.token)
          } else {
            ws.send(JSON.stringify({ type: 'error', message: '请先发送认证消息' }))
            ws.close(4003, 'Auth required')
          }
          return
        }

        // 已认证：处理业务消息
        if (!client.authenticated) {
          ws.close(4003, 'Not authenticated')
          return
        }
        this.handleMessage(client, msg).catch((err) => {
          logger.error(`[WS] 消息处理异常: ${err.message}`)
        })
      } catch {
        ws.send(JSON.stringify({ type: 'error', message: '消息格式错误' }))
      }
    })

    ws.on('close', () => {
      clearTimeout(authTimer)
      this.clients.delete(ws)
      if (client.authenticated) {
        logger.info(`[WS] 用户 ${client.username ?? '未知'} 断开，当前: ${this.clients.size}`)
      }
    })
  }

  /**
   * 处理认证消息
   */
  private handleAuth(client: WSClient, token: string) {
    if (!token || typeof token !== 'string') {
      client.ws.send(JSON.stringify({ type: 'auth', success: false, message: '缺少 token' }))
      client.ws.close(4001, 'Missing token')
      return
    }

    try {
      const secret = process.env.JWT_SECRET
      if (!secret) throw AppError.internal('JWT_SECRET 未配置')

      const decoded = jwt.verify(token, secret, { issuer: 'dotcms' }) as JwtPayload

      if (decoded.type !== 'access') {
        client.ws.send(JSON.stringify({ type: 'auth', success: false, message: '请使用 Access Token' }))
        client.ws.close(4001, 'Invalid token type')
        return
      }

      client.userId = decoded.id
      client.username = decoded.username
      client.roleId = decoded.roleId
      client.authenticated = true
      this.clients.set(client.ws, client)

      client.ws.send(
        JSON.stringify({
          type: 'auth',
          success: true,
          userId: client.userId,
          message: '认证成功',
        }),
      )

      logger.info(`[WS] 用户 ${decoded.username} 已连接，当前: ${this.clients.size}`)
    } catch {
      client.ws.send(JSON.stringify({ type: 'auth', success: false, message: 'Token 无效或已过期' }))
      client.ws.close(4001, 'Invalid token')
    }
  }

  /**
   * 检查用户是否有权订阅指定频道
   *
   * 规则：
   *   - 公开频道（PUBLIC_CHANNELS）→ 任意已认证用户
   *   - user:{userId} 频道 → 仅本人可订阅
   *   - 受保护频道 → 需要 JWT 中对应权限（通过 prisma 查角色权限）
   */
  private async canSubscribe(client: WSClient, channel: string): Promise<boolean> {
    // 公开频道
    if (PUBLIC_CHANNELS.has(channel)) return true

    // 个人频道：user:{id} 格式，仅本人
    if (channel.startsWith('user:')) {
      const targetUserId = channel.slice(5)
      return client.userId === targetUserId
    }

    // 受保护频道 — 需要特定权限
    const requiredPerm = CHANNEL_PERMISSIONS[channel]
    if (requiredPerm) {
      // 简单检查：通过角色 ID 查数据库权限
      try {
        const { prisma } = await import('@dotcms/db')
        const role = await prisma.role.findFirst({ where: { id: client.roleId } })
        if (role?.isSystem) return true
        const perms = await prisma.rolePermission.findMany({
          where: { roleId: client.roleId },
          include: { permission: { select: { resource: true, action: true } } },
        })
        const userPerms = perms.map((p) => `${p.permission.resource}:${p.permission.action}`)
        return userPerms.includes(requiredPerm) || userPerms.includes('*')
      } catch {
        return false
      }
    }

    // 未知频道 — 拒绝（白名单策略）
    logger.warn(`[WS] 未知频道拒绝订阅: ${channel} (user=${client.userId})`)
    return false
  }

  /**
   * 处理已认证用户的业务消息
   */
  private async handleMessage(client: WSClient, msg: Record<string, unknown>) {
    switch (msg.type) {
      case 'subscribe':
        if (msg.channel && typeof msg.channel === 'string') {
          const allowed = await this.canSubscribe(client, msg.channel)
          if (!allowed) {
            client.ws.send(
              JSON.stringify({
                type: 'error',
                code: 'FORBIDDEN',
                message: `无权订阅频道: ${msg.channel}`,
              }),
            )
            logger.warn(`[WS] 用户 ${client.userId} 无权订阅: ${msg.channel}`)
            return
          }
          client.channels.add(msg.channel)
          client.ws.send(JSON.stringify({ type: 'subscribed', channel: msg.channel }))
        }
        break
      case 'unsubscribe':
        if (msg.channel && typeof msg.channel === 'string') {
          client.channels.delete(msg.channel)
          client.ws.send(JSON.stringify({ type: 'unsubscribed', channel: msg.channel }))
        }
        break
      case 'ping':
        client.ws.send(JSON.stringify({ type: 'pong', time: Date.now() }))
        break
    }
  }

  /** 向指定用户推送（跨实例） */
  sendToUser(userId: string, data: unknown) {
    // 本地推送
    this.sendToUserLocal(userId, data)
    // 跨实例推送
    pubsub.publishToUser(userId, { payload: data }).catch(() => {})
  }

  /** 仅本地向指定用户推送 */
  private sendToUserLocal(userId: string, data: unknown) {
    for (const [, client] of this.clients) {
      if (client.userId === userId && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(JSON.stringify(data))
      }
    }
  }

  /** 向频道广播（跨实例） */
  broadcast(channel: string, data: unknown) {
    // 本地广播
    this.broadcastLocal(channel, data)
    // 跨实例广播
    pubsub.publish(CHANNELS.WS_BROADCAST, { channel, payload: data }).catch(() => {})
  }

  /** 仅本地向频道广播 */
  private broadcastLocal(channel: string, data: unknown) {
    for (const [, client] of this.clients) {
      if (client.channels.has(channel) && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(JSON.stringify({ ...data, channel }))
      }
    }
  }

  /** 全局广播（跨实例） */
  broadcastAll(data: unknown) {
    this.broadcastAllLocal(data)
    pubsub.publish(CHANNELS.WS_BROADCAST, { payload: data }).catch(() => {})
  }

  /** 仅本地全局广播 */
  private broadcastAllLocal(data: unknown) {
    for (const [, client] of this.clients) {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(JSON.stringify(data))
      }
    }
  }

  get clientCount() {
    return this.clients.size
  }
}

export const wsService = new WebSocketService()
