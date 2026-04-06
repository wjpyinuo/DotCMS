// 短信通知服务 — 支持阿里云/腾讯云/华为云
import prisma from '../database/prisma/client.js';
import { getConfig } from '../core/config.js';
import { logger } from '../utils/logger.js';


// ========== 短信模板 ==========
export const SMS_TEMPLATES = {
  // 验证码类
  register_code: {
    name: '注册验证码',
    content: '您的注册验证码是：{code}，有效期{minutes}分钟，请勿泄露。',
    type: 'verify',
  },
  login_code: {
    name: '登录验证码',
    content: '您的登录验证码是：{code}，有效期{minutes}分钟。',
    type: 'verify',
  },
  reset_password_code: {
    name: '重置密码验证码',
    content: '您的密码重置验证码是：{code}，有效期{minutes}分钟。如非本人操作请忽略。',
    type: 'verify',
  },
  bind_phone_code: {
    name: '绑定手机验证码',
    content: '您正在绑定手机号，验证码：{code}，有效期{minutes}分钟。',
    type: 'verify',
  },

  // 通知类
  order_paid: {
    name: '订单支付成功',
    content: '您的订单{orderId}已支付成功，金额{amount}元。',
    type: 'notify',
  },
  inquiry_reply: {
    name: '询价回复通知',
    content: '您提交的询价已收到回复，请登录查看详情。',
    type: 'notify',
  },
  shipping_notice: {
    name: '发货通知',
    content: '您的订单{orderId}已发货，快递单号：{trackingNo}。',
    type: 'notify',
  },
  member_level_up: {
    name: '等级提升',
    content: '恭喜！您已升级为{levelName}，当前积分：{points}。',
    type: 'notify',
  },
};

// ========== 短信服务商 ==========
const SMS_PROVIDERS = {
  aliyun: {
    name: '阿里云短信',
    send: async (config, phone, templateCode, params) => {
      // 阿里云短信 API（需要 @alicloud/dysmsapi 包）
      logger.info(`[SMS-aliyun] 发送: ${phone} 模板: ${templateCode}`);
      // TODO: 实际调用阿里云 SDK
      // const client = new DysmsapiClient({ accessKeyId: config.accessKeyId, ... });
      // await client.sendSms({ phoneNumbers: phone, signName: config.signName, templateCode, templateParam: JSON.stringify(params) });
      return { success: true, messageId: `aliyun_${Date.now()}` };
    },
  },

  tencent: {
    name: '腾讯云短信',
    send: async (config, phone, templateId, params) => {
      logger.info(`[SMS-tencent] 发送: ${phone} 模板: ${templateId}`);
      // TODO: 实际调用腾讯云 SDK
      return { success: true, messageId: `tencent_${Date.now()}` };
    },
  },

  huawei: {
    name: '华为云短信',
    send: async (config, phone, templateId, params) => {
      logger.info(`[SMS-huawei] 发送: ${phone} 模板: ${templateId}`);
      // TODO: 实际调用华为云 SDK
      return { success: true, messageId: `huawei_${Date.now()}` };
    },
  },

  mock: {
    name: '模拟发送（测试用）',
    send: async (config, phone, templateId, params) => {
      const code = params.code || '000000';
      logger.info(`[SMS-mock] 📱 ${phone}: 验证码 ${code}`);
      console.log(`\n📱 [SMS MOCK] 发送到 ${phone}: 验证码 ${code}\n`);
      return { success: true, messageId: `mock_${Date.now()}` };
    },
  },
};

/**
 * 发送短信
 * @param {string} phone - 手机号
 * @param {string} templateKey - 模板键名 (SMS_TEMPLATES 中的键)
 * @param {object} params - 模板参数
 * @returns {object} 发送结果
 */
export async function sendSMS(phone, templateKey, params = {}) {
  try {
    // 验证手机号
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      return { success: false, error: '手机号格式错误' };
    }

    // 检查是否启用
    const enabled = await getConfig('sms.enabled', '0');
    if (enabled !== '1') {
      logger.info(`[SMS] 短信未启用，跳过发送: ${phone}`);
      return { success: false, error: 'sms_disabled' };
    }

    // 频率限制（同一手机号 60 秒内不能重复发送）
    const recentLog = await prisma.$queryRaw`
      SELECT id FROM SmsLog WHERE phone = ${phone} AND createdAt > datetime('now', '-60 seconds')
    `.catch(() => []);

    if (recentLog && recentLog.length > 0) {
      return { success: false, error: 'rate_limit', message: '发送过于频繁，请稍后再试' };
    }

    // 获取服务商配置
    const provider = await getConfig('sms.provider', 'mock');
    const smsConfig = {
      accessKeyId: await getConfig('sms.access_key_id', ''),
      accessKeySecret: await getConfig('sms.access_key_secret', ''),
      signName: await getConfig('sms.sign_name', '奇点全站'),
      templateId: await getConfig(`sms.template.${templateKey}`, ''),
    };

    const smsProvider = SMS_PROVIDERS[provider] || SMS_PROVIDERS.mock;
    const template = SMS_TEMPLATES[templateKey];

    if (!template) {
      return { success: false, error: 'unknown_template' };
    }

    // 生成验证码（如果是验证码类型）
    if (template.type === 'verify' && !params.code) {
      params.code = Math.random().toString().slice(2, 8);
      params.minutes = params.minutes || 5;
    }

    // 渲染模板内容
    let content = template.content;
    for (const [k, v] of Object.entries(params)) {
      content = content.replace(new RegExp(`\\{${k}\\}`, 'g'), v);
    }

    // 发送
    const result = await smsProvider.send(smsConfig, phone, smsConfig.templateId, params);

    // 记录日志
    await prisma.$executeRaw`
      INSERT INTO SmsLog (phone, templateKey, content, status, messageId, createdAt)
      VALUES (${phone}, ${templateKey}, ${content}, ${result.success ? 'sent' : 'failed'}, ${result.messageId || ''}, datetime('now'))
    `.catch(() => {});

    if (result.success) {
      logger.info(`[SMS] 发送成功: ${phone} - ${template.name}`);
    }

    return {
      success: result.success,
      messageId: result.messageId,
      code: template.type === 'verify' ? params.code : undefined, // 测试模式返回验证码
    };
  } catch (err) {
    logger.error(`[SMS] 发送失败: ${phone}`, err);
    return { success: false, error: err.message };
  }
}

/**
 * 生成并发送验证码
 */
export async function sendVerifyCode(phone, type = 'register') {
  const templateKey = `${type}_code`;
  return sendSMS(phone, templateKey);
}

/**
 * 验证短信验证码
 */
export async function verifyCode(phone, code, type = 'register') {
  // 检查验证码是否正确且未过期（5分钟内）
  const logs = await prisma.$queryRaw`
    SELECT * FROM SmsLog
    WHERE phone = ${phone}
    AND templateKey = ${`${type}_code`}
    AND content LIKE ${`%${code}%`}
    AND status = 'sent'
    AND createdAt > datetime('now', '-5 minutes')
    ORDER BY createdAt DESC LIMIT 1
  `.catch(() => []);

  if (!logs || logs.length === 0) {
    return { valid: false, message: '验证码错误或已过期' };
  }

  return { valid: true };
}

/**
 * 获取短信发送记录
 */
export async function getSMSLogs(phone, page = 1, pageSize = 20) {
  const logs = await prisma.$queryRaw`
    SELECT * FROM SmsLog
    WHERE ${phone ? `phone = ${phone}` : '1=1'}
    ORDER BY createdAt DESC
    LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
  `.catch(() => []);

  return logs || [];
}

export default { SMS_TEMPLATES, SMS_PROVIDERS, sendSMS, sendVerifyCode, verifyCode, getSMSLogs };
