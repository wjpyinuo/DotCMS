import { logger } from '../utils/logger'

const codeStore = new Map<string, { code: string; expires: number }>()

export async function sendCode(phone: string): Promise<boolean> {
  const code = String(Math.floor(100000 + Math.random() * 900000))
  codeStore.set(phone, { code, expires: Date.now() + 5 * 60 * 1000 })

  // 生产环境对接短信 API
  const apiUrl = process.env.SMS_API_URL
  if (apiUrl) {
    try {
      await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code, signName: process.env.SMS_SIGN_NAME }),
      })
      logger.info(`[SMS] 验证码已发送: ${phone}`)
    } catch (err) { logger.error('[SMS] 发送失败:', err); return false }
  } else {
    logger.info(`[SMS] 开发模式验证码: ${phone} = ${code}`)
  }
  return true
}

export function verifyCode(phone: string, code: string): boolean {
  const entry = codeStore.get(phone)
  if (!entry) return false
  if (Date.now() > entry.expires) { codeStore.delete(phone); return false }
  if (entry.code !== code) return false
  codeStore.delete(phone)
  return true
}
