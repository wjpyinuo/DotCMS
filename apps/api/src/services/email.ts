import nodemailer from 'nodemailer'
import type { Transporter } from 'nodemailer'
import { logger } from '../utils/logger'

// ---- 单例 Transport，避免每次发信重建连接 ----
let transporter: Transporter | null = null

function getTransport(): Transporter {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 465),
      secure: true,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    })
  }
  return transporter
}

export async function sendMail(to: string, subject: string, html: string): Promise<boolean> {
  if (!process.env.SMTP_HOST) {
    logger.warn('[Email] SMTP 未配置，跳过发送')
    return false
  }
  try {
    await getTransport().sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject,
      html,
    })
    logger.info(`[Email] 已发送: ${to}`)
    return true
  } catch (err) {
    logger.error('[Email] 发送失败:', err)
    return false
  }
}

export async function sendWelcomeEmail(to: string, nickname: string): Promise<boolean> {
  return sendMail(to, '欢迎注册！', `<h2>欢迎 ${nickname}！</h2><p>您的账号已创建成功。</p>`)
}
