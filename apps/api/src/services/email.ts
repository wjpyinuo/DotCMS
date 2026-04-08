import nodemailer from 'nodemailer'
import { logger } from '../utils/logger'

function getTransport() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 465),
    secure: true,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  })
}

export async function sendMail(to: string, subject: string, html: string) {
  try {
    const transporter = getTransport()
    await transporter.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, html })
    logger.info(`[Email] 已发送: ${to}`)
  } catch (err) { logger.error('[Email] 发送失败:', err) }
}

export async function sendWelcomeEmail(to: string, nickname: string) {
  await sendMail(to, '欢迎注册！', `<h2>欢迎 ${nickname}！</h2><p>您的账号已创建成功。</p>`)
}
