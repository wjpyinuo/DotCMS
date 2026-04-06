// 防作弊中间件 - IP限制 / 频率限制 / 设备指纹
import type { Request, Response, NextFunction, RequestHandler } from 'express';

interface IpRecord {
  lastAt: number;
  hourKey: string;
  hourCount: number;
  dayKey: string;
  dayCount: number;
}

interface DeviceRecord {
  count: number;
  ips: string[];
}

// 内存存储（生产环境建议换 Redis）
const ipRecords = new Map<string, IpRecord>();
const deviceFingerprints = new Map<string, DeviceRecord>();

interface AntiCheatOptions {
  maxPerIpPerDay?: number;
  maxPerIpPerHour?: number;
  cooldownMs?: number;
}

/**
 * 抽奖防刷中间件
 */
export function lotteryAntiCheat(options: AntiCheatOptions = {}): RequestHandler {
  const { maxPerIpPerDay = 50, maxPerIpPerHour = 20, cooldownMs = 1000 } = options;

  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || (req.headers['x-forwarded-for'] as string) || 'unknown';
    const now = Date.now();
    const hourKey = `${ip}:${Math.floor(now / 3600000)}`;
    const dayKey = `${ip}:${Math.floor(now / 86400000)}`;

    // 冷却检测
    const record = ipRecords.get(ip);
    if (record) {
      if (now - record.lastAt < cooldownMs) {
        return res.status(429).json({
          code: 429,
          message: '请求过于频繁，请稍后再试',
          retryAfter: Math.ceil((cooldownMs - (now - record.lastAt)) / 1000),
        });
      }

      // 小时限制
      if (record.hourKey === hourKey && record.hourCount >= maxPerIpPerHour) {
        return res.status(429).json({ code: 429, message: '该IP每小时抽奖次数已达上限' });
      }

      // 天限制
      if (record.dayKey === dayKey && record.dayCount >= maxPerIpPerDay) {
        return res.status(429).json({ code: 429, message: '该IP今日抽奖次数已达上限' });
      }

      // 更新计数
      record.lastAt = now;
      if (record.hourKey === hourKey) {
        record.hourCount++;
      } else {
        record.hourKey = hourKey;
        record.hourCount = 1;
      }
      if (record.dayKey === dayKey) {
        record.dayCount++;
      } else {
        record.dayKey = dayKey;
        record.dayCount = 1;
      }
    } else {
      ipRecords.set(ip, { lastAt: now, hourKey, hourCount: 1, dayKey, dayCount: 1 });
    }

    // 设备指纹检测
    const fingerprint = (req.headers['x-device-fingerprint'] as string) || '';
    if (fingerprint) {
      const fpRecord = deviceFingerprints.get(fingerprint);
      if (fpRecord) {
        if (!fpRecord.ips.includes(ip)) {
          fpRecord.ips.push(ip);
          if (fpRecord.ips.length > 5) {
            return res.status(429).json({ code: 429, message: '检测到异常行为，请联系客服' });
          }
        }
        fpRecord.count++;
      } else {
        deviceFingerprints.set(fingerprint, { count: 1, ips: [ip] });
      }
    }

    (req as Request & { antiCheat: { ip: string; fingerprint: string; verified: boolean } }).antiCheat = {
      ip,
      fingerprint,
      verified: true,
    };
    next();
  };
}

/**
 * 清理过期的 IP 记录（每小时执行一次）
 */
export function cleanupAntiCheatRecords(): void {
  const now = Date.now();
  const oneDayAgo = now - 86400000;

  for (const [ip, record] of ipRecords.entries()) {
    if (record.lastAt < oneDayAgo) {
      ipRecords.delete(ip);
    }
  }

  for (const [fp, record] of deviceFingerprints.entries()) {
    if (record.count < 3) {
      deviceFingerprints.delete(fp);
    }
  }
}

/**
 * 获取防作弊统计
 */
export function getAntiCheatStats() {
  return {
    trackedIps: ipRecords.size,
    trackedDevices: deviceFingerprints.size,
  };
}
