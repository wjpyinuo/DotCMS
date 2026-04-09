/**
 * WebSocket 服务 — 实时消息推送
 *
 * 安全增强：
 *   - JWT 不再放在 URL query 中（避免日志/浏览器历史泄露）
 *   - 认证通过首条消息完成（5 秒超时）
 *   - 未认证的连接不注册到客户端列表
 */
import { WebSocketServer as WSS, WebSocket } from 'ws'
import type { IncomingMessage } from 'node:http'
import jwt from 'jsonwebtoken'
import { logger } from '../utils/logger'

const AUTH_TIMEOUT_MS = 5000

interface WSClient {
  ws: WebSocket
  userId?: string
  username?: string
  channels: Set<string>
  authenticated: boolean
}

class WebSocketService {
  private wss: WSS | null = null
  /** 仅存储已认证的客户端 */
  private clients = new Map<WebSocket, WSClient>()

  init(server: import('node:http').Server) {
    this.wss = new WSS({ server, path: '/ws' })
    this.wss.on('connection', (ws, req) => this.handleConnection(ws, req))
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
        this.handleMessage(client, msg)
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
      if (!secret) throw new Error('JWT_SECRET 未设置')

      const decoded = jwt.verify(token, secret, { issuer: 'dotcms' }) as any

      if (decoded.type !== 'access') {
        client.ws.send(JSON.stringify({ type: 'auth', success: false, message: '请使用 Access Token' }))
        client.ws.close(4001, 'Invalid token type')
        return
      }

      client.userId = decoded.id
      client.username = decoded.username
      client.authenticated = true
      this.clients.set(client.ws, client)

      client.ws.send(JSON.stringify({
        type: 'auth',
        success: true,
        userId: client.userId,
        message: '认证成功',
      }))

      logger.info(`[WS] 用户 ${decoded.username} 已连接，当前: ${this.clients.size}`)
    } catch {
      client.ws.send(JSON.stringify({ type: 'auth', success: false, message: 'Token 无效或已过期' }))
      client.ws.close(4001, 'Invalid token')
    }
  }

  /**
   * 处理已认证用户的业务消息
   */
  private handleMessage(client: WSClient, msg: any) {
    switch (msg.type) {
      case 'subscribe':
        if (msg.channel && typeof msg.channel === 'string') {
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

  /** 向指定用户推送 */
  sendToUser(userId: string, data: any) {
    for (const [, client] of this.clients) {
      if (client.userId === userId && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(JSON.stringify(data))
      }
    }
  }

  /** 向频道广播 */
  broadcast(channel: string, data: any) {
    for (const [, client] of this.clients) {
      if (client.channels.has(channel) && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(JSON.stringify({ ...data, channel }))
      }
    }
  }

  /** 全局广播 */
  broadcastAll(data: any) {
    for (const [, client] of this.clients) {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(JSON.stringify(data))
      }
    }
  }

  get clientCount() { return this.clients.size }
}

export const wsService = new WebSocketService()
