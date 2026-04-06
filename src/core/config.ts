/**
 * 系统配置管理
 *
 * 统一管理所有系统配置项，支持：
 * - 默认值（代码级）
 * - 数据库持久化
 * - 环境变量覆盖
 * - 分组查询
 */
import prisma from '../database/prisma/client.js';
import { logger } from '../utils/logger.js';
import { cache } from './cache/index.js';

interface ConfigEntry {
  value: string;
  group: string;
}

type ConfigMap = Record<string, ConfigEntry>;

// ---- 默认配置定义 ----
const DEFAULT_CONFIGS: ConfigMap = {
  // 站点信息
  'site.name':          { value: '我的企业网站', group: 'site' },
  'site.logo':          { value: '', group: 'site' },
  'site.favicon':       { value: '', group: 'site' },
  'site.description':   { value: '', group: 'site' },
  'site.keywords':      { value: '', group: 'site' },
  'site.icp':           { value: '', group: 'site' },
  'site.copyright':     { value: '', group: 'site' },
  'site.language':      { value: 'zh-CN', group: 'site' },
  'site.timezone':      { value: 'Asia/Shanghai', group: 'site' },

  // 主题
  'theme.active':       { value: 'default', group: 'theme' },

  // SEO
  'seo.title_suffix':   { value: ' - 我的企业网站', group: 'seo' },
  'seo.enable_sitemap': { value: '1', group: 'seo' },
  'seo.enable_robots':  { value: '1', group: 'seo' },

  // 安全
  'security.encryption_key':   { value: '', group: 'security' },
  'security.jwt_secret':       { value: '', group: 'security' },
  'security.jwt_expires':      { value: '7d', group: 'security' },
  'security.login_captcha':    { value: '1', group: 'security' },
  'security.login_attempts':   { value: '5', group: 'security' },
  'security.ip_blacklist':     { value: '[]', group: 'security' },
  'security.domain_binding':   { value: '0', group: 'security' },

  // 邮件
  'mail.host':       { value: '', group: 'mail' },
  'mail.port':       { value: '465', group: 'mail' },
  'mail.secure':     { value: '1', group: 'mail' },
  'mail.user':       { value: '', group: 'mail' },
  'mail.pass':       { value: '', group: 'mail' },
  'mail.from_name':  { value: '', group: 'mail' },
  'mail.from_addr':  { value: '', group: 'mail' },

  // 会员
  'member.enable_register':    { value: '1', group: 'member' },
  'member.need_email_verify':  { value: '0', group: 'member' },
  'member.need_review':        { value: '0', group: 'member' },
  'member.default_role':       { value: 'member', group: 'member' },

  // 上传
  'upload.max_size':       { value: '10485760', group: 'upload' },
  'upload.allowed_types':  { value: 'jpg,jpeg,png,gif,webp,pdf,doc,docx,xls,xlsx,zip,rar', group: 'upload' },
  'upload.driver':         { value: 'local', group: 'upload' },

  // 缓存
  'cache.enabled': { value: '1', group: 'cache' },
  'cache.ttl':     { value: '3600', group: 'cache' },
};

/**
 * 获取配置值（通过统一缓存层）
 */
export async function getConfig(key: string, defaultValue: string | null = null): Promise<string | null> {
  const cacheKey = `config:${key}`;

  return cache.remember(cacheKey, 300, async () => {
    try {
      const config = await prisma.systemConfig.findUnique({ where: { key } });
      return config?.value ?? DEFAULT_CONFIGS[key]?.value ?? defaultValue;
    } catch {
      return DEFAULT_CONFIGS[key]?.value ?? defaultValue;
    }
  });
}

/**
 * 设置配置值
 */
export async function setConfig(key: string, value: unknown, group: string = 'general') {
  await cache.delete(`config:${key}`);
  return prisma.systemConfig.upsert({
    where: { key },
    update: { value: String(value), updatedAt: new Date() },
    create: { key, value: String(value), group },
  });
}

/**
 * 批量设置配置
 */
export async function setConfigs(configs: Record<string, unknown>) {
  const promises = Object.entries(configs).map(([key, value]) => {
    cache.delete(`config:${key}`);
    return prisma.systemConfig.upsert({
      where: { key },
      update: { value: String(value), updatedAt: new Date() },
      create: { key, value: String(value), group: key.split('.')[0] || 'general' },
    });
  });
  return Promise.all(promises);
}

/**
 * 获取分组配置
 */
export async function getConfigsByGroup(group: string): Promise<Record<string, string>> {
  const configs = await prisma.systemConfig.findMany({ where: { group } });
  const result: Record<string, string> = {};
  configs.forEach((c) => { result[c.key] = c.value; });
  return result;
}

/**
 * 获取全部配置（默认值 + 数据库覆盖）
 */
export async function getAllConfigs(): Promise<Record<string, string>> {
  try {
    const configs = await prisma.systemConfig.findMany();
    const result: Record<string, string> = {};
    // 填充默认值
    for (const [key, cfg] of Object.entries(DEFAULT_CONFIGS)) {
      result[key] = cfg.value;
    }
    // 数据库值覆盖
    configs.forEach((c) => { result[c.key] = c.value; });
    return result;
  } catch {
    // 数据库不可用时返回默认值
    const result: Record<string, string> = {};
    for (const [key, cfg] of Object.entries(DEFAULT_CONFIGS)) {
      result[key] = cfg.value;
    }
    return result;
  }
}

/**
 * 初始化默认配置（安装时调用）
 */
export async function initDefaultConfigs(): Promise<void> {
  for (const [key, cfg] of Object.entries(DEFAULT_CONFIGS)) {
    await prisma.systemConfig.upsert({
      where: { key },
      update: {},
      create: { key, value: cfg.value, group: cfg.group },
    });
  }
  logger.info('默认配置初始化完成');
}

/**
 * 清除配置缓存
 */
export async function clearConfigCache(): Promise<void> {
  const keys = await cache.keys('config:*');
  for (const key of keys) {
    await cache.delete(key);
  }
}

export { DEFAULT_CONFIGS };
