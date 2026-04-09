/**
 * WebSocket 服务 — 实时消息推送
 */
import { WebSocketServer as WSS, WebSocket } from 'ws'
import type { IncomingMessage } from 'node:http'
import jwt from 'jsonwebtoken'
import { logger } from '../utils/logger'

interface WSClient {
  ws: WebSocket
  userId?: string
  channels: Set<string>
}

class WebSocketService {
  private wss: WSS | null = null
  private clients = new Map<WebSocket, WSClient>()

  init(server: import('node:http').Server) {
    this.wss = new WSS({ server, path: '/ws' })
    this.wss.on('connection', (ws, req) => this.handleConnection(ws, req))
  }

  private handleConnection(ws: WebSocket, req: IncomingMessage) {
    // ---- JWT 鉴权：从 URL query 或首条消息获取 token ----
    const url = new URL(req.url ?? '', `http://${req.headers.host}`)
    const token = url.searchParams.get('token')

    const client: WSClient = { ws, channels: new Set(['system']) }

    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET!, { issuer: 'dotcms' }) as any
        if (decoded.type === 'refresh') {
          ws.close(4001, '请使用 Access Token')
          return
        }
        client.userId = decoded.id
        logger.info(`[WS] 用户 ${decoded.username} 已连接`)
      } catch {
        ws.close(4001, 'Token 无效或已过期')
        return
      }
    }

    this.clients.set(ws, client)
    logger.info(`[WS] 客户端连接，当前: ${this.clients.size}`)

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString())
        this.handleMessage(client, msg)
      } catch { /* 忽略非法消息 */ }
    })

    ws.on('close', () => {
      this.clients.delete(ws)
      logger.info(`[WS] 客户端断开，当前: ${this.clients.size}`)
    })

    ws.send(JSON.stringify({
      type: 'connected',
      message: 'WebSocket 已连接',
      userId: client.userId,
    }))
  }

  private handleMessage(client: WSClient, msg: any) {
    switch (msg.type) {
      case 'subscribe':
        if (msg.channel) client.channels.add(msg.channel)
        break
      case 'unsubscribe':
        client.channels.delete(msg.channel)
        break
    }
  }

  // 向指定用户推送
  sendToUser(userId: string, data: any) {
    for (const [, client] of this.clients) {
      if (client.userId === userId && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(JSON.stringify(data))
      }
    }
  }

  // 向频道广播
  broadcast(channel: string, data: any) {
    for (const [, client] of this.clients) {
      if (client.channels.has(channel) && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(JSON.stringify({ ...data, channel }))
      }
    }
  }

  // 全局广播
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
