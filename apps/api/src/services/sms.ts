import { logger } from '../utils/logger'
import { getRedisClient } from './cache'

// 内存降级存储
const memStore = new Map<string, { code: string; expires: number }>()
const memRateLimit = new Map<string, number>()

const CODE_TTL = 300   // 5 分钟
const RATE_WINDOW = 60 // 60 秒内不可重发

/**
 * 获取 Redis（可选，不可用时降级到内存）
 */
function redis() {
  try {
    const r = getRedisClient()
    if (r && r.status === 'ready') return r
  } catch { /* 未初始化 */ }
  return null
}

/**
 * 发送短信验证码
 */
export async function sendCode(phone: string): Promise<boolean> {
  // ---- 速率限制 ----
  const r = redis()
  if (r) {
    const rateKey = `sms:rate:${phone}`
    const exists = await r.set(rateKey, '1', 'EX', RATE_WINDOW, 'NX')
    if (!exists) {
      logger.warn(`[SMS] 发送频率限制: ${phone}`)
      return false
    }
  } else {
    const lastSent = memRateLimit.get(phone) || 0
    if (Date.now() - lastSent < RATE_WINDOW * 1000) {
      logger.warn(`[SMS] 发送频率限制: ${phone}`)
      return false
    }
    memRateLimit.set(phone, Date.now())
  }

  // ---- 生成验证码 ----
  const code = String(Math.floor(100000 + Math.random() * 900000))

  // ---- 存储 ----
  if (r) {
    await r.setex(`sms:code:${phone}`, CODE_TTL, code)
  } else {
    memStore.set(phone, { code, expires: Date.now() + CODE_TTL * 1000 })
  }

  // ---- 发送 ----
  const apiUrl = process.env.SMS_API_URL
  if (apiUrl) {
    try {
      await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code, signName: process.env.SMS_SIGN_NAME }),
      })
      logger.info(`[SMS] 验证码已发送: ${phone}`)
    } catch (err) {
      logger.error('[SMS] 发送失败:', err)
      return false
    }
  } else {
    logger.info(`[SMS] 开发模式验证码: ${phone} = ${code}`)
  }
  return true
}

/**
 * 校验验证码（验证后自动销毁）
 */
export async function verifyCode(phone: string, code: string): Promise<boolean> {
  const r = redis()
  if (r) {
    const stored = await r.get(`sms:code:${phone}`)
    if (!stored) return false
    await r.del(`sms:code:${phone}`)
    return stored === code
  }

  const entry = memStore.get(phone)
  if (!entry) return false
  if (Date.now() > entry.expires) { memStore.delete(phone); return false }
  memStore.delete(phone)
  return entry.code === code
}
