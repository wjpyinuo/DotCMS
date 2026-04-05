// 系统配置管理
import { PrismaClient } from '@prisma/client';

let prisma;
function getPrisma() {
  if (!prisma) prisma = new PrismaClient();
  return prisma;
}

// 默认配置
const DEFAULT_CONFIGS = {
  // 站点信息
  'site.name': { value: '我的企业网站', group: 'site' },
  'site.logo': { value: '', group: 'site' },
  'site.favicon': { value: '', group: 'site' },
  'site.description': { value: '', group: 'site' },
  'site.keywords': { value: '', group: 'site' },
  'site.icp': { value: '', group: 'site' }, // 备案号
  'site.copyright': { value: '', group: 'site' },
  'site.language': { value: 'zh-CN', group: 'site' },
  'site.timezone': { value: 'Asia/Shanghai', group: 'site' },

  // 主题
  'theme.active': { value: 'default', group: 'theme' },

  // SEO
  'seo.title_suffix': { value: ' - 我的企业网站', group: 'seo' },
  'seo.enable_sitemap': { value: '1', group: 'seo' },
  'seo.enable_robots': { value: '1', group: 'seo' },

  // 安全
  'security.encryption_key': { value: '', group: 'security' },
  'security.jwt_secret': { value: '', group: 'security' },
  'security.jwt_expires': { value: '7d', group: 'security' },
  'security.login_captcha': { value: '1', group: 'security' },
  'security.login_attempts': { value: '5', group: 'security' },
  'security.ip_blacklist': { value: '[]', group: 'security' },
  'security.domain_binding': { value: '0', group: 'security' },

  // 邮件
  'mail.host': { value: '', group: 'mail' },
  'mail.port': { value: '465', group: 'mail' },
  'mail.secure': { value: '1', group: 'mail' },
  'mail.user': { value: '', group: 'mail' },
  'mail.pass': { value: '', group: 'mail' },
  'mail.from_name': { value: '', group: 'mail' },
  'mail.from_addr': { value: '', group: 'mail' },

  // 会员
  'member.enable_register': { value: '1', group: 'member' },
  'member.need_email_verify': { value: '0', group: 'member' },
  'member.need_review': { value: '0', group: 'member' },
  'member.default_role': { value: 'member', group: 'member' },

  // 上传
  'upload.max_size': { value: '10485760', group: 'upload' }, // 10MB
  'upload.allowed_types': { value: 'jpg,jpeg,png,gif,webp,pdf,doc,docx,xls,xlsx,zip,rar', group: 'upload' },
  'upload.driver': { value: 'local', group: 'upload' },

  // 缓存
  'cache.enabled': { value: '1', group: 'cache' },
  'cache.ttl': { value: '3600', group: 'cache' },
};

/**
 * 获取配置值
 */
export async function getConfig(key, defaultValue = null) {
  const db = getPrisma();
  const config = await db.systemConfig.findUnique({ where: { key } });
  if (config) return config.value;
  if (DEFAULT_CONFIGS[key]) return DEFAULT_CONFIGS[key].value;
  return defaultValue;
}

/**
 * 设置配置值
 */
export async function setConfig(key, value, group = 'general') {
  const db = getPrisma();
  return db.systemConfig.upsert({
    where: { key },
    update: { value: String(value), updatedAt: new Date() },
    create: { key, value: String(value), group },
  });
}

/**
 * 批量设置配置
 */
export async function setConfigs(configs) {
  const db = getPrisma();
  const promises = Object.entries(configs).map(([key, value]) =>
    db.systemConfig.upsert({
      where: { key },
      update: { value: String(value), updatedAt: new Date() },
      create: { key, value: String(value), group: key.split('.')[0] || 'general' },
    })
  );
  return Promise.all(promises);
}

/**
 * 获取分组配置
 */
export async function getConfigsByGroup(group) {
  const db = getPrisma();
  const configs = await db.systemConfig.findMany({ where: { group } });
  const result = {};
  configs.forEach(c => { result[c.key] = c.value; });
  return result;
}

/**
 * 获取全部配置
 */
export async function getAllConfigs() {
  const db = getPrisma();
  const configs = await db.systemConfig.findMany();
  const result = {};
  // 先填充默认值
  for (const [key, cfg] of Object.entries(DEFAULT_CONFIGS)) {
    result[key] = cfg.value;
  }
  // 数据库值覆盖
  configs.forEach(c => { result[c.key] = c.value; });
  return result;
}

/**
 * 初始化默认配置
 */
export async function initDefaultConfigs() {
  const db = getPrisma();
  for (const [key, cfg] of Object.entries(DEFAULT_CONFIGS)) {
    await db.systemConfig.upsert({
      where: { key },
      update: {},
      create: { key, value: cfg.value, group: cfg.group },
    });
  }
}

export { DEFAULT_CONFIGS };
