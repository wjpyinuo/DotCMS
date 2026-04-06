// 第三方登录服务 — 微信/QQ/GitHub/Google/微博
import prisma from '../database/prisma/client.js';
import crypto from 'crypto';


// 支持的第三方平台
export const OAUTH_PROVIDERS = {
  wechat: {
    name: '微信',
    icon: '💬',
    authUrl: 'https://open.weixin.qq.com/connect/qrconnect',
    tokenUrl: 'https://api.weixin.qq.com/sns/oauth2/access_token',
    userUrl: 'https://api.weixin.qq.com/sns/userinfo',
    scope: 'snsapi_login',
    fields: { appId: 'APPID', appSecret: 'APPSECRET', redirectUri: 'REDIRECT_URI' },
  },
  qq: {
    name: 'QQ',
    icon: '🐧',
    authUrl: 'https://graph.qq.com/oauth2.0/authorize',
    tokenUrl: 'https://graph.qq.com/oauth2.0/token',
    userUrl: 'https://graph.qq.com/user/get_user_info',
    scope: 'get_user_info',
    fields: { appId: 'APPID', appSecret: 'APPKEY', redirectUri: 'REDIRECT_URI' },
  },
  github: {
    name: 'GitHub',
    icon: '🐙',
    authUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    userUrl: 'https://api.github.com/user',
    scope: 'user:email',
    fields: { appId: 'client_id', appSecret: 'client_secret', redirectUri: 'redirect_uri' },
  },
  google: {
    name: 'Google',
    icon: '🔍',
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    userUrl: 'https://www.googleapis.com/oauth2/v2/userinfo',
    scope: 'email profile',
    fields: { appId: 'client_id', appSecret: 'client_secret', redirectUri: 'redirect_uri' },
  },
  weibo: {
    name: '微博',
    icon: '🔥',
    authUrl: 'https://api.weibo.com/oauth2/authorize',
    tokenUrl: 'https://api.weibo.com/oauth2/access_token',
    userUrl: 'https://api.weibo.com/2/users/show.json',
    scope: 'all',
    fields: { appId: 'client_id', appSecret: 'client_secret', redirectUri: 'redirect_uri' },
  },
  alipay: {
    name: '支付宝',
    icon: '💰',
    authUrl: 'https://openauth.alipay.com/oauth2/publicAppAuthorize.htm',
    tokenUrl: 'https://openapi.alipay.com/gateway.do',
    userUrl: 'https://openapi.alipay.com/gateway.do',
    scope: 'auth_user',
    fields: { appId: 'app_id', appSecret: 'private_key', redirectUri: 'redirect_uri' },
  },
  dingtalk: {
    name: '钉钉',
    icon: '📌',
    authUrl: 'https://login.dingtalk.com/oauth2/auth',
    tokenUrl: 'https://api.dingtalk.com/v1.0/oauth2/userAccessToken',
    userUrl: 'https://api.dingtalk.com/v1.0/contact/users/me',
    scope: 'openid',
    fields: { appId: 'appId', appSecret: 'appSecret', redirectUri: 'redirect_uri' },
  },
};

/**
 * 生成授权 URL
 */
export function getAuthUrl(provider, config) {
  const p = OAUTH_PROVIDERS[provider];
  if (!p) throw new Error(`不支持的平台: ${provider}`);

  const state = crypto.randomBytes(16).toString('hex');
  const params = new URLSearchParams({
    [p.fields.appId]: config.appId,
    [p.fields.redirectUri]: config.redirectUri,
    response_type: 'code',
    scope: p.scope,
    state,
  });

  return { url: `${p.authUrl}?${params.toString()}`, state };
}

/**
 * 用 code 换取 access_token
 */
export async function exchangeToken(provider, code, config) {
  const p = OAUTH_PROVIDERS[provider];

  const params = new URLSearchParams({
    [p.fields.appId]: config.appId,
    [p.fields.appSecret]: config.appSecret,
    code,
    grant_type: 'authorization_code',
    [p.fields.redirectUri]: config.redirectUri,
  });

  const res = await fetch(p.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' },
    body: params.toString(),
  });

  const data = await res.json();

  if (data.errcode || data.error) {
    throw new Error(data.errmsg || data.error_description || '授权失败');
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    openId: data.openid || data.open_id,
    unionId: data.unionid || data.union_id,
    expiresIn: data.expires_in,
  };
}

/**
 * 获取第三方用户信息
 */
export async function getUserInfo(provider, accessToken, openId) {
  const p = OAUTH_PROVIDERS[provider];
  let url;

  switch (provider) {
    case 'wechat':
      url = `${p.userUrl}?access_token=${accessToken}&openid=${openId}&lang=zh_CN`;
      break;
    case 'qq':
      url = `${p.userUrl}?access_token=${accessToken}&oauth_consumer_key=${openId}&openid=${openId}`;
      break;
    case 'weibo':
      url = `${p.userUrl}?access_token=${accessToken}&uid=${openId}`;
      break;
    default:
      url = p.userUrl;
  }

  const res = await fetch(url, {
    headers: provider === 'github' ? { 'Authorization': `Bearer ${accessToken}`, 'Accept': 'application/json' } : {},
  });

  const data = await res.json();

  if (data.errcode) throw new Error(data.errmsg || '获取用户信息失败');

  // 标准化用户信息
  return {
    provider,
    openId: data.openid || data.open_id || data.id?.toString() || openId,
    unionId: data.unionid || data.union_id || '',
    nickname: data.nickname || data.name || data.screen_name || '',
    avatar: data.headimgurl || data.figureurl_qq_2 || data.avatar_url || data.profile_image_url_large || data.avatar || '',
    gender: normalizeGender(data.sex || data.gender),
    city: data.city || '',
    province: data.province || '',
    country: data.country || '',
  };
}

function normalizeGender(g) {
  if (g === 1 || g === 'male' || g === 'm') return 'male';
  if (g === 2 || g === 'female' || g === 'f') return 'female';
  return 'unknown';
}

/**
 * 绑定社交账号到已有用户
 */
export async function bindAccount(userId, provider, socialInfo) {
  const existing = await prisma.$queryRaw`
    SELECT * FROM SocialAccount WHERE provider = ${provider} AND openId = ${socialInfo.openId}
  `.catch(() => []);

  if (existing && existing.length > 0) {
    throw new Error(`该${OAUTH_PROVIDERS[provider]?.name || provider}账号已绑定其他用户`);
  }

  return prisma.$executeRaw`
    INSERT INTO SocialAccount (userId, provider, openId, unionId, nickname, avatar, rawData, createdAt, updatedAt)
    VALUES (${userId}, ${provider}, ${socialInfo.openId}, ${socialInfo.unionId || ''}, ${socialInfo.nickname || ''}, ${socialInfo.avatar || ''}, ${JSON.stringify(socialInfo)}, datetime('now'), datetime('now'))
  `.catch(() => {
    // 表可能不存在，忽略
  });
}

/**
 * 通过社交账号查找/创建用户
 */
export async function findOrCreateUser(provider, socialInfo) {
  // 查找已绑定的社交账号
  const accounts = await prisma.$queryRaw`
    SELECT * FROM SocialAccount WHERE provider = ${provider} AND openId = ${socialInfo.openId}
  `.catch(() => []);

  if (accounts && accounts.length > 0) {
    const user = await prisma.user.findUnique({ where: { id: accounts[0].userId } });
    if (user) return { user, isNew: false };
  }

  // 创建新用户
  const role = await prisma.role.findFirst({ where: { name: '普通会员' } })
    || await prisma.role.create({ data: { name: '普通会员', permissions: '[]' } });

  const username = `${provider}_${socialInfo.openId.substring(0, 12)}`;
  const user = await prisma.user.create({
    data: {
      username,
      email: '',
      password: crypto.randomBytes(32).toString('hex'), // 随机密码，无法直接登录
      nickname: socialInfo.nickname || username,
      avatar: socialInfo.avatar || '',
      status: 1,
      roleId: role.id,
      points: 20, // 注册奖励
    },
  });

  // 绑定社交账号
  await bindAccount(user.id, provider, socialInfo);

  return { user, isNew: true };
}

/**
 * 解绑社交账号
 */
export async function unbindAccount(userId, provider) {
  await prisma.$executeRaw`
    DELETE FROM SocialAccount WHERE userId = ${userId} AND provider = ${provider}
  `.catch(() => {});
}

/**
 * 获取用户绑定的所有社交账号
 */
export async function getBoundAccounts(userId) {
  const accounts = await prisma.$queryRaw`
    SELECT provider, openId, nickname, avatar, createdAt FROM SocialAccount WHERE userId = ${userId}
  `.catch(() => []);

  return (accounts || []).map(a => ({
    ...a,
    providerName: OAUTH_PROVIDERS[a.provider]?.name || a.provider,
    icon: OAUTH_PROVIDERS[a.provider]?.icon || '🔗',
  }));
}

export default { OAUTH_PROVIDERS, getAuthUrl, exchangeToken, getUserInfo, findOrCreateUser, bindAccount, unbindAccount, getBoundAccounts };
