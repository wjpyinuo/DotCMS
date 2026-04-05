// 简单 WebSocket 实现 - 基于原生 HTTP Upgrade（无外部依赖）
import { createHash } from 'crypto';
import { logger } from '../utils/logger.js';

// WebSocket 握手 magic string
const WS_MAGIC_STRING = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export class WebSocketServer {
  constructor(httpServer) {
    this.clients = new Map(); // sessionId -> Set<socket>
    this.userSockets = new Map(); // userId -> Set<socket>

    httpServer.on('upgrade', (req, socket, head) => {
      if (!req.url.startsWith('/ws/customer-service')) {
        socket.destroy();
        return;
      }

      try {
        const key = req.headers['sec-websocket-key'];
        const acceptKey = createHash('sha1')
          .update(key + WS_MAGIC_STRING)
          .digest('base64');

        const headers = [
          'HTTP/1.1 101 Switching Protocols',
          'Upgrade: websocket',
          'Connection: Upgrade',
          `Sec-WebSocket-Accept: ${acceptKey}`,
          '',
          '',
        ].join('\r\n');

        socket.write(headers);

        // 从 URL 解析 sessionId 和 userId
        const url = new URL(req.url, `http://${req.headers.host}`);
        const sessionId = url.searchParams.get('sessionId') || 'anonymous';
        const userId = url.searchParams.get('userId') || '';

        const ws = new WSConnection(socket, sessionId, userId);
        this.addClient(ws);

        socket.on('error', (err) => {
          logger.warn('WebSocket error:', err.message);
          this.removeClient(ws);
        });
      } catch (err) {
        logger.error('WebSocket upgrade error:', err.message);
        socket.destroy();
      }
    });

    logger.info('✅ WebSocket 服务器初始化完成');
  }

  addClient(ws) {
    if (!this.clients.has(ws.sessionId)) {
      this.clients.set(ws.sessionId, new Set());
    }
    this.clients.get(ws.sessionId).add(ws);

    if (ws.userId) {
      if (!this.userSockets.has(ws.userId)) {
        this.userSockets.set(ws.userId, new Set());
      }
      this.userSockets.get(ws.userId).add(ws);
    }
  }

  removeClient(ws) {
    const sessionClients = this.clients.get(ws.sessionId);
    if (sessionClients) {
      sessionClients.delete(ws);
      if (sessionClients.size === 0) this.clients.delete(ws.sessionId);
    }

    if (ws.userId) {
      const userClients = this.userSockets.get(ws.userId);
      if (userClients) {
        userClients.delete(ws);
        if (userClients.size === 0) this.userSockets.delete(ws.userId);
      }
    }
  }

  // 向某个会话的所有客户端广播消息
  broadcastToSession(sessionId, data) {
    const clients = this.clients.get(sessionId);
    if (!clients) return;
    const msg = JSON.stringify(data);
    for (const ws of clients) {
      ws.send(msg);
    }
  }

  // 向某个用户的所有客户端发送消息
  sendToUser(userId, data) {
    const clients = this.userSockets.get(userId);
    if (!clients) return;
    const msg = JSON.stringify(data);
    for (const ws of clients) {
      ws.send(msg);
    }
  }

  // 广播新会话通知（给所有管理端）
  broadcastToAdmins(data) {
    const msg = JSON.stringify(data);
    for (const [key, clients] of this.userSockets) {
      for (const ws of clients) {
        if (ws.isAdmin) ws.send(msg);
      }
    }
  }

  getOnlineCount() {
    let count = 0;
    for (const clients of this.clients.values()) {
      count += clients.size;
    }
    return count;
  }
}

class WSConnection {
  constructor(socket, sessionId, userId) {
    this.socket = socket;
    this.sessionId = sessionId;
    this.userId = userId;
    this.isAdmin = false;
    this.isAlive = true;
    this.buffer = Buffer.alloc(0);

    socket.on('data', (data) => this._onData(data));
    socket.on('close', () => {});
    socket.on('end', () => {});
  }

  send(data) {
    if (this.socket.destroyed) return;
    try {
      const frame = encodeFrame(typeof data === 'string' ? data : JSON.stringify(data));
      this.socket.write(frame);
    } catch {}
  }

  _onData(data) {
    this.buffer = Buffer.concat([this.buffer, data]);
    while (this.buffer.length >= 2) {
      const result = decodeFrame(this.buffer);
      if (!result) break;

      this.buffer = this.buffer.slice(result.consumed);

      if (result.opcode === 0x1) {
        // Text frame
        try {
          const msg = JSON.parse(result.payload.toString('utf8'));
          this._handleMessage(msg);
        } catch {}
      } else if (result.opcode === 0x8) {
        // Close
        this.socket.end();
      } else if (result.opcode === 0x9) {
        // Ping - respond with pong
        const pong = encodeFrame(result.payload.toString(), 0xA);
        this.socket.write(pong);
      }
    }
  }

  _handleMessage(msg) {
    if (msg.type === 'admin') {
      this.isAdmin = true;
    }
    // 其他消息类型可以在控制器中处理
  }
}

function encodeFrame(data, opcode = 0x1) {
  const payload = Buffer.from(data, 'utf8');
  const maskBit = 0; // 服务器发客户端不需要 mask
  let header;

  if (payload.length < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = maskBit | payload.length;
  } else if (payload.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = maskBit | 126;
    header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = maskBit | 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
  }

  return Buffer.concat([header, payload]);
}

function decodeFrame(buffer) {
  if (buffer.length < 2) return null;

  const firstByte = buffer[0];
  const secondByte = buffer[1];
  const opcode = firstByte & 0x0F;
  const masked = (secondByte & 0x80) !== 0;
  let payloadLength = secondByte & 0x7F;
  let offset = 2;

  if (payloadLength === 126) {
    if (buffer.length < 4) return null;
    payloadLength = buffer.readUInt16BE(2);
    offset = 4;
  } else if (payloadLength === 127) {
    if (buffer.length < 10) return null;
    payloadLength = Number(buffer.readBigUInt64BE(2));
    offset = 10;
  }

  if (masked) {
    if (buffer.length < offset + 4) return null;
    offset += 4; // skip mask key
  }

  if (buffer.length < offset + payloadLength) return null;

  let payload = buffer.slice(offset, offset + payloadLength);

  if (masked) {
    const maskKey = buffer.slice(offset - 4, offset);
    for (let i = 0; i < payload.length; i++) {
      payload[i] ^= maskKey[i % 4];
    }
  }

  return { opcode, payload, consumed: offset + payloadLength };
}
