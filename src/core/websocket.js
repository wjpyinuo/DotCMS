// WebSocket 服务器 - 客服实时通信 + 抽奖实时广播
import { createHash } from 'crypto';
import { logger } from '../utils/logger.js';
import jwt from 'jsonwebtoken';

const WS_MAGIC_STRING = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const JWT_SECRET = process.env.JWT_SECRET;

export class WebSocketServer {
  constructor(httpServer) {
    this.clients = new Map(); // sessionId -> Set<socket>
    this.userSockets = new Map(); // userId -> Set<socket>
    this.adminSockets = new Set(); // 管理端 WebSocket
    this.lotteryRooms = new Map(); // activityId -> Set<socket>

    httpServer.on('upgrade', (req, socket, head) => {
      try {
        const url = new URL(req.url, `http://${req.headers.host}`);

        // 客服 WebSocket
        if (url.pathname === '/ws/customer-service') {
          this._handleUpgrade(req, socket, 'customer-service', url);
        }
        // 抽奖 WebSocket
        else if (url.pathname === '/ws/lottery') {
          this._handleUpgrade(req, socket, 'lottery', url);
        }
        // 管理端 WebSocket
        else if (url.pathname === '/ws/admin') {
          this._handleUpgrade(req, socket, 'admin', url);
        }
        else {
          socket.destroy();
        }
      } catch (err) {
        logger.error('WebSocket upgrade error:', err.message);
        socket.destroy();
      }
    });

    // 心跳检测（每30秒）
    this._heartbeatInterval = setInterval(() => {
      this._allSockets().forEach(ws => {
        if (!ws.isAlive) {
          ws.socket.destroy();
          this._removeFromAll(ws);
          return;
        }
        ws.isAlive = false;
        try {
          ws.send(JSON.stringify({ type: 'ping' }));
        } catch {}
      });
    }, 30000);

    logger.info('✅ WebSocket 服务器初始化完成 (客服+抽奖+管理)');
  }

  _handleUpgrade(req, socket, type, url) {
    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    const acceptKey = createHash('sha1')
      .update(key + WS_MAGIC_STRING)
      .digest('base64');

    // 验证 token（admin 和客服管理端必须验证）
    const token = url.searchParams.get('token') || '';
    let decodedUser = null;

    if (type === 'admin') {
      if (!token) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      try {
        decodedUser = jwt.verify(token, JWT_SECRET);
      } catch {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
    } else if (type === 'customer-service' || type === 'lottery') {
      // 公开频道：尝试验证但不强制
      if (token) {
        try {
          decodedUser = jwt.verify(token, JWT_SECRET);
        } catch { /* 忽略无效 token */ }
      }
    }

    const headers = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${acceptKey}`,
      '',
      '',
    ].join('\r\n');

    socket.write(headers);

    const sessionId = url.searchParams.get('sessionId') || '';
    const userId = decodedUser?.id || url.searchParams.get('userId') || '';
    const activityId = url.searchParams.get('activityId') || '';

    const ws = new WSConnection(socket, {
      type,
      sessionId,
      userId,
      activityId,
      token,
      user: decodedUser,
    });

    this._registerClient(ws);

    socket.on('error', (err) => {
      logger.warn(`WebSocket error (${type}):`, err.message);
      this._removeFromAll(ws);
    });

    // 发送连接确认
    ws.send({
      type: 'connected',
      channel: type,
      timestamp: Date.now(),
    });
  }

  _registerClient(ws) {
    if (ws.sessionId) {
      if (!this.clients.has(ws.sessionId)) {
        this.clients.set(ws.sessionId, new Set());
      }
      this.clients.get(ws.sessionId).add(ws);
    }

    if (ws.userId) {
      if (!this.userSockets.has(ws.userId)) {
        this.userSockets.set(ws.userId, new Set());
      }
      this.userSockets.get(ws.userId).add(ws);
    }

    if (ws.type === 'admin') {
      this.adminSockets.add(ws);
    }

    if (ws.type === 'lottery' && ws.activityId) {
      if (!this.lotteryRooms.has(ws.activityId)) {
        this.lotteryRooms.set(ws.activityId, new Set());
      }
      this.lotteryRooms.get(ws.activityId).add(ws);
    }
  }

  _removeFromAll(ws) {
    if (ws.sessionId) {
      const s = this.clients.get(ws.sessionId);
      if (s) { s.delete(ws); if (s.size === 0) this.clients.delete(ws.sessionId); }
    }
    if (ws.userId) {
      const s = this.userSockets.get(ws.userId);
      if (s) { s.delete(ws); if (s.size === 0) this.userSockets.delete(ws.userId); }
    }
    if (ws.type === 'admin') {
      this.adminSockets.delete(ws);
    }
    if (ws.activityId) {
      const s = this.lotteryRooms.get(ws.activityId);
      if (s) { s.delete(ws); if (s.size === 0) this.lotteryRooms.delete(ws.activityId); }
    }
  }

  _allSockets() {
    const result = [];
    for (const s of this.clients.values()) result.push(...s);
    for (const s of this.lotteryRooms.values()) result.push(...s);
    result.push(...this.adminSockets);
    return result;
  }

  // ========== 客服相关 ==========

  broadcastToSession(sessionId, data) {
    const clients = this.clients.get(sessionId);
    if (!clients) return 0;
    let sent = 0;
    for (const ws of clients) { ws.send(data); sent++; }
    return sent;
  }

  sendToUser(userId, data) {
    const clients = this.userSockets.get(userId);
    if (!clients) return 0;
    let sent = 0;
    for (const ws of clients) { ws.send(data); sent++; }
    return sent;
  }

  notifyAdmins(data) {
    let sent = 0;
    for (const ws of this.adminSockets) { ws.send(data); sent++; }
    return sent;
  }

  // ========== 抽奖相关 ==========

  /**
   * 向抽奖活动房间广播
   */
  broadcastToLottery(activityId, data) {
    const clients = this.lotteryRooms.get(activityId);
    if (!clients) return 0;
    let sent = 0;
    for (const ws of clients) { ws.send(data); sent++; }
    return sent;
  }

  /**
   * 广播中奖公告
   */
  broadcastWin(activityId, prizeName) {
    return this.broadcastToLottery(activityId, {
      type: 'lottery_win',
      prizeName,
      timestamp: Date.now(),
    });
  }

  /**
   * 广播红包雨
   */
  broadcastRedbag(activityId, redbag) {
    return this.broadcastToLottery(activityId, {
      type: 'redbag_drop',
      id: redbag.id,
      x: redbag.x,
      amount: redbag.amount,
      timestamp: Date.now(),
    });
  }

  // ========== 统计 ==========

  getStats() {
    return {
      customerServiceSessions: this.clients.size,
      totalClients: this._allSockets().length,
      adminClients: this.adminSockets.size,
      lotteryRooms: this.lotteryRooms.size,
    };
  }

  destroy() {
    clearInterval(this._heartbeatInterval);
    for (const ws of this._allSockets()) {
      try { ws.socket.destroy(); } catch {}
    }
  }
}

class WSConnection {
  constructor(socket, opts = {}) {
    this.socket = socket;
    this.type = opts.type || 'unknown';
    this.sessionId = opts.sessionId || '';
    this.userId = opts.userId || '';
    this.activityId = opts.activityId || '';
    this.token = opts.token || '';
    this.isAlive = true;
    this.isAdmin = opts.type === 'admin';
    this.buffer = Buffer.alloc(0);
    this._lastPong = Date.now();

    socket.on('data', (data) => this._onData(data));
    socket.on('close', () => {});
    socket.on('end', () => {});
  }

  send(data) {
    if (this.socket.destroyed) return;
    try {
      const payload = typeof data === 'string' ? data : JSON.stringify(data);
      const frame = encodeFrame(payload);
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
        try {
          const msg = JSON.parse(result.payload.toString('utf8'));
          this._handleMessage(msg);
        } catch {}
      } else if (result.opcode === 0x8) {
        this.socket.end();
      } else if (result.opcode === 0x9) {
        const pong = encodeFrame(result.payload.toString(), 0xA);
        this.socket.write(pong);
      } else if (result.opcode === 0xA) {
        this.isAlive = true;
        this._lastPong = Date.now();
      }
    }
  }

  _handleMessage(msg) {
    if (msg.type === 'pong') {
      this.isAlive = true;
      this._lastPong = Date.now();
    }
    if (msg.type === 'admin') {
      this.isAdmin = true;
    }
  }
}

function encodeFrame(data, opcode = 0x1) {
  const payload = Buffer.from(data, 'utf8');
  const maskBit = 0;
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
    offset += 4;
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
