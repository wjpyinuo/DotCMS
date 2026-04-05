// OAuth + SMS + 清理 API 控制器
import { success } from '../../utils/response.js';
import prisma from '../../database/prisma/client.js';
import { OAUTH_PROVIDERS, getAuthUrl, exchangeToken, getUserInfo, findOrCreateUser, getBoundAccounts, unbindAccount } from '../../services/oauth.service.js';
import { sendSMS, sendVerifyCode, verifyCode, getSMSLogs, SMS_TEMPLATES } from '../../services/sms.service.js';
import { runAllCleanups, runCleanup, getCleanupJobs } from '../../core/jobs/cleanup.js';
import { generateToken } from '../middleware/auth.js';
import { getConfig } from '../../core/config.js';
import bcrypt from 'bcryptjs';

// ========== 第三方登录 ==========

/**
 * 获取支持的第三方登录平台
 */
export async function oauthProviders(req, res, next) {
  try {
    const providers = Object.entries(OAUTH_PROVIDERS).map(([key, p]) => ({
      key,
      name: p.name,
      icon: p.icon,
    }));
    res.json(success(providers));
  } catch (err) { next(err); }
}

/**
 * 获取授权 URL
 */
export async function oauthUrl(req, res, next) {
  try {
    const { provider } = req.params;
    const config = {
      appId: await getConfig(`oauth.${provider}.app_id`, ''),
      redirectUri: await getConfig(`oauth.${provider}.redirect_uri`, `${req.protocol}://${req.get('host')}/api/oauth/${provider}/callback`),
    };

    if (!config.appId) {
      return res.status(400).json({ code: 400, message: `${OAUTH_PROVIDERS[provider]?.name || provider} 未配置` });
    }

    const { url, state } = getAuthUrl(provider, config);
    res.json(success({ url, state }));
  } catch (err) { next(err); }
}

/**
 * OAuth 回调处理
 */
export async function oauthCallback(req, res, next) {
  try {
    const { provider } = req.params;
    const { code } = req.query;

    if (!code) return res.status(400).json({ code: 400, message: '授权码缺失' });

    const config = {
      appId: await getConfig(`oauth.${provider}.app_id`, ''),
      appSecret: await getConfig(`oauth.${provider}.app_secret`, ''),
      redirectUri: await getConfig(`oauth.${provider}.redirect_uri`, `${req.protocol}://${req.get('host')}/api/oauth/${provider}/callback`),
    };

    // 换 token
    const tokenData = await exchangeToken(provider, code, config);

    // 获取用户信息
    const socialInfo = await getUserInfo(provider, tokenData.accessToken, tokenData.openId);

    // 查找或创建用户
    const { user, isNew } = await findOrCreateUser(provider, socialInfo);

    // 生成 JWT
    const token = generateToken(user);

    res.json(success({
      token,
      user: { id: user.id, username: user.username, nickname: user.nickname, avatar: user.avatar },
      isNew,
      social: socialInfo,
    }, isNew ? '注册成功' : '登录成功'));
  } catch (err) { next(err); }
}

/**
 * 获取当前用户绑定的社交账号
 */
export async function myAccounts(req, res, next) {
  try {
    const accounts = await getBoundAccounts(req.user.id);
    res.json(success(accounts));
  } catch (err) { next(err); }
}

/**
 * 解绑社交账号
 */
export async function unbindSocial(req, res, next) {
  try {
    const { provider } = req.params;
    await unbindAccount(req.user.id, provider);
    res.json(success(null, '解绑成功'));
  } catch (err) { next(err); }
}

// ========== 短信接口 ==========

/**
 * 发送验证码
 */
export async function sendCode(req, res, next) {
  try {
    const { phone, type = 'register' } = req.body;
    if (!phone) return res.status(400).json({ code: 400, message: '请输入手机号' });

    const result = await sendVerifyCode(phone, type);

    if (!result.success) {
      const msg = result.error === 'rate_limit' ? result.message
        : result.error === 'sms_disabled' ? '短信功能未启用'
        : '发送失败';
      return res.status(400).json({ code: 400, message: msg });
    }

    // 测试模式返回验证码
    const data = {};
    if (result.code) data.code = result.code;

    res.json(success(data, '验证码已发送'));
  } catch (err) { next(err); }
}

/**
 * 验证短信验证码
 */
export async function checkCode(req, res, next) {
  try {
    const { phone, code, type = 'register' } = req.body;
    if (!phone || !code) return res.status(400).json({ code: 400, message: '参数不完整' });

    const result = await verifyCode(phone, code, type);
    res.json(success({ valid: result.valid }, result.message || (result.valid ? '验证通过' : '验证失败')));
  } catch (err) { next(err); }
}

/**
 * 手机号注册
 */
export async function phoneRegister(req, res, next) {
  try {
    const { phone, code, password, nickname } = req.body;
    if (!phone || !code || !password) return res.status(400).json({ code: 400, message: '参数不完整' });

    // 验证码
    const verify = await verifyCode(phone, code, 'register');
    if (!verify.valid) return res.status(400).json({ code: 400, message: '验证码错误或已过期' });

    // 检查注册开关
    const enableReg = await getConfig('member.enable_register', '1');
    if (enableReg !== '1') return res.status(403).json({ code: 403, message: '注册功能已关闭' });

    // 检查是否已注册
    const existing = await prisma.user.findFirst({ where: { phone } });
    if (existing) return res.status(400).json({ code: 400, message: '该手机号已注册' });

    // 注册
    const role = await prisma.role.findFirst({ where: { name: '普通会员' } })
      || await prisma.role.create({ data: { name: '普通会员', permissions: '[]' } });

    const user = await prisma.user.create({
      data: {
        username: `phone_${phone}`,
        email: '',
        password: await bcrypt.hash(password, 12),
        nickname: nickname || phone.slice(0, 3) + '****' + phone.slice(-4),
        phone,
        status: 1,
        roleId: role.id,
        points: 20,
      },
    });

    const token = generateToken(user);
    res.status(201).json(success({
      token,
      user: { id: user.id, username: user.username, nickname: user.nickname, phone: user.phone },
    }, '注册成功'));
  } catch (err) { next(err); }
}

/**
 * 手机号登录
 */
export async function phoneLogin(req, res, next) {
  try {
    const { phone, code } = req.body;
    if (!phone || !code) return res.status(400).json({ code: 400, message: '参数不完整' });

    const verify = await verifyCode(phone, code, 'login');
    if (!verify.valid) return res.status(400).json({ code: 400, message: '验证码错误或已过期' });

    const user = await prisma.user.findFirst({ where: { phone } });
    if (!user) return res.status(404).json({ code: 404, message: '该手机号未注册' });
    if (user.status === 0) return res.status(403).json({ code: 403, message: '账号已被禁用' });

    const token = generateToken(user);
    res.json(success({
      token,
      user: { id: user.id, username: user.username, nickname: user.nickname, phone: user.phone },
    }, '登录成功'));
  } catch (err) { next(err); }
}

/**
 * 短信日志查询（管理员）
 */
export async function smsLogList(req, res, next) {
  try {
    const { phone, page = 1, pageSize = 20 } = req.query;
    const logs = await getSMSLogs(phone, Number(page), Number(pageSize));
    res.json(success(logs));
  } catch (err) { next(err); }
}

/**
 * 短信模板列表
 */
export async function smsTemplateList(req, res, next) {
  try {
    const templates = Object.entries(SMS_TEMPLATES).map(([key, t]) => ({
      key,
      name: t.name,
      type: t.type,
      content: t.content,
    }));
    res.json(success(templates));
  } catch (err) { next(err); }
}

// ========== 清理任务 ==========

/**
 * 获取清理任务列表
 */
export async function cleanupList(req, res, next) {
  try {
    res.json(success(getCleanupJobs()));
  } catch (err) { next(err); }
}

/**
 * 执行全部清理
 */
export async function cleanupAll(req, res, next) {
  try {
    const results = await runAllCleanups();
    res.json(success(results, '清理完成'));
  } catch (err) { next(err); }
}

/**
 * 执行单个清理任务
 */
export async function cleanupSingle(req, res, next) {
  try {
    const { job } = req.params;
    const result = await runCleanup(job);
    res.json(success(result, '清理完成'));
  } catch (err) { next(err); }
}
