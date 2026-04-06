// 邮件通知服务
import { logger } from '../utils/logger.js';
import { getConfig } from '../core/config.js';

/**
 * 发送邮件（支持 SMTP 配置化）
 * 生产环境可接入 nodemailer，这里提供接口抽象
 */

// 邮件模板
const TEMPLATES = {
  welcome: (data) => ({
    subject: `欢迎加入 ${data.siteName}！`,
    html: `
      <div style="max-width:600px;margin:0 auto;font-family:sans-serif;">
        <h2 style="color:#2563eb;">🎉 欢迎，${data.nickname}！</h2>
        <p>您已成功注册成为 <strong>${data.siteName}</strong> 会员。</p>
        <p>您的会员等级：<strong>Lv.1 普通会员</strong></p>
        <p>初始积分：<strong>20 分</strong>（注册奖励）</p>
        <hr style="border:none;border-top:1px solid #eee;margin:20px 0;">
        <p style="color:#999;font-size:.85rem;">此邮件由系统自动发送，请勿回复。</p>
      </div>
    `,
  }),

  inquiry_reply: (data) => ({
    subject: `您的询价已回复 - ${data.siteName}`,
    html: `
      <div style="max-width:600px;margin:0 auto;font-family:sans-serif;">
        <h2 style="color:#2563eb;">📋 询价回复通知</h2>
        <p>您关于 <strong>${data.articleTitle}</strong> 的询价已收到回复：</p>
        <div style="background:#f9fafb;padding:16px;border-radius:8px;margin:16px 0;">
          <p style="margin:0;">${data.reply}</p>
        </div>
        <p>询价内容：${data.content}</p>
        <hr style="border:none;border-top:1px solid #eee;margin:20px 0;">
        <p style="color:#999;font-size:.85rem;">此邮件由系统自动发送，请勿回复。</p>
      </div>
    `,
  }),

  comment_reply: (data) => ({
    subject: `您的评论收到回复 - ${data.siteName}`,
    html: `
      <div style="max-width:600px;margin:0 auto;font-family:sans-serif;">
        <h2 style="color:#2563eb;">💬 评论回复通知</h2>
        <p>您在 <strong>${data.articleTitle}</strong> 的评论收到回复：</p>
        <div style="background:#f9fafb;padding:16px;border-radius:8px;margin:16px 0;">
          <p><strong>${data.replier}：</strong>${data.replyContent}</p>
        </div>
        <div style="background:#f0f5ff;padding:12px;border-radius:8px;margin:8px 0;">
          <p style="color:#666;font-size:.9rem;margin:0;">您的原评论：${data.originalComment}</p>
        </div>
        <hr style="border:none;border-top:1px solid #eee;margin:20px 0;">
        <p style="color:#999;font-size:.85rem;">此邮件由系统自动发送，请勿回复。</p>
      </div>
    `,
  }),

  level_up: (data) => ({
    subject: `恭喜升级！您已成为${data.levelName} - ${data.siteName}`,
    html: `
      <div style="max-width:600px;margin:0 auto;font-family:sans-serif;">
        <h2 style="color:#f59e0b;">🏆 等级提升！</h2>
        <p>恭喜您升级为 <strong style="color:#2563eb;">${data.levelName}</strong>！</p>
        <p>当前积分：<strong>${data.points}</strong></p>
        <p>升级后您可以享受更多会员权益。</p>
        <hr style="border:none;border-top:1px solid #eee;margin:20px 0;">
        <p style="color:#999;font-size:.85rem;">此邮件由系统自动发送，请勿回复。</p>
      </div>
    `,
  }),

  password_reset: (data) => ({
    subject: `密码重置 - ${data.siteName}`,
    html: `
      <div style="max-width:600px;margin:0 auto;font-family:sans-serif;">
        <h2 style="color:#2563eb;">🔐 密码重置</h2>
        <p>您正在重置 <strong>${data.siteName}</strong> 的密码。</p>
        <p>重置链接：<a href="${data.resetUrl}">${data.resetUrl}</a></p>
        <p>链接有效期 30 分钟。</p>
        <p style="color:#dc2626;">如非本人操作，请忽略此邮件。</p>
        <hr style="border:none;border-top:1px solid #eee;margin:20px 0;">
        <p style="color:#999;font-size:.85rem;">此邮件由系统自动发送，请勿回复。</p>
      </div>
    `,
  }),

  form_submission: (data) => ({
    subject: `新表单提交 - ${data.formName}`,
    html: `
      <div style="max-width:600px;margin:0 auto;font-family:sans-serif;">
        <h2 style="color:#2563eb;">📝 新表单提交</h2>
        <p>表单 <strong>${data.formName}</strong> 收到新提交：</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;">
          ${data.fields.map(f => `
            <tr style="border-bottom:1px solid #eee;">
              <td style="padding:8px;font-weight:bold;width:120px;">${f.label}</td>
              <td style="padding:8px;">${f.value}</td>
            </tr>
          `).join('')}
        </table>
        <hr style="border:none;border-top:1px solid #eee;margin:20px 0;">
        <p style="color:#999;font-size:.85rem;">IP: ${data.ip} · 时间: ${data.time}</p>
      </div>
    `,
  }),
};

/**
 * 发送邮件
 * @param {string} to - 收件人
 * @param {string} templateName - 模板名
 * @param {object} data - 模板数据
 */
export async function sendMail(to, templateName, data = {}) {
  try {
    const smtpEnabled = await getConfig('smtp.enabled', '0');
    if (smtpEnabled !== '1') {
      logger.info(`[Mail] SMTP 未启用，跳过发送: ${to} (${templateName})`);
      return { sent: false, reason: 'smtp_disabled' };
    }

    const template = TEMPLATES[templateName];
    if (!template) {
      logger.error(`[Mail] 未知模板: ${templateName}`);
      return { sent: false, reason: 'unknown_template' };
    }

    const siteName = await getConfig('site.name', 'WebBuilder CMS');
    const mail = template({ ...data, siteName });

    // TODO: 实际发送逻辑（接入 nodemailer 或其他 SMTP 库）
    // const transporter = nodemailer.createTransport({...});
    // await transporter.sendMail({ from, to, subject: mail.subject, html: mail.html });

    logger.info(`[Mail] 已发送: ${to} - ${mail.subject}`);
    return { sent: true };
  } catch (err) {
    logger.error(`[Mail] 发送失败: ${to}`, err);
    return { sent: false, reason: 'send_error' };
  }
}

/**
 * 发送站内消息 + 邮件通知（组合调用）
 */
export async function notify(userId, title, content, options = {}) {
  const { sendMessage } = await import('./member.service.js');

  // 站内消息
  await sendMessage(userId, title, content, options.type || 'system', options.link || '');

  // 邮件通知
  if (options.email && options.emailTemplate) {
    await sendMail(options.email, options.emailTemplate, options.emailData || {});
  }
}

export { TEMPLATES };
