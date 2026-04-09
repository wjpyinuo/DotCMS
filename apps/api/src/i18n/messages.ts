/**
 * API 国际化 — 错误消息多语言支持
 *
 * 用法：
 *   1. 请求中通过 Accept-Language 或 ?lang= 参数指定语言
 *   2. AppError 使用 error code，前端根据 code 自行翻译
 *   3. 服务端也可通过 t() 获取翻译后的消息
 */

type Locale = 'zh-CN' | 'en-US'

const messages: Record<string, Record<Locale, string>> = {
  BAD_REQUEST: {
    'zh-CN': '请求参数错误',
    'en-US': 'Bad request',
  },
  UNAUTHORIZED: {
    'zh-CN': '未登录或 Token 已过期',
    'en-US': 'Unauthorized or token expired',
  },
  FORBIDDEN: {
    'zh-CN': '没有权限执行此操作',
    'en-US': 'Forbidden',
  },
  NOT_FOUND: {
    'zh-CN': '资源不存在',
    'en-US': 'Not found',
  },
  CONFLICT: {
    'zh-CN': '资源冲突',
    'en-US': 'Conflict',
  },
  TOO_MANY_REQUESTS: {
    'zh-CN': '请求过于频繁，请稍后再试',
    'en-US': 'Too many requests, please try again later',
  },
  INTERNAL_ERROR: {
    'zh-CN': '服务器内部错误',
    'en-US': 'Internal server error',
  },
  // Auth
  LOGIN_FAILED: {
    'zh-CN': '用户名或密码错误',
    'en-US': 'Invalid username or password',
  },
  ACCOUNT_LOCKED: {
    'zh-CN': '登录失败次数过多，账户已临时锁定 15 分钟',
    'en-US': 'Too many failed attempts, account locked for 15 minutes',
  },
  ACCOUNT_DISABLED: {
    'zh-CN': '账号已被禁用',
    'en-US': 'Account is disabled',
  },
  USERNAME_EXISTS: {
    'zh-CN': '用户名或邮箱已存在',
    'en-US': 'Username or email already exists',
  },
  TOKEN_REVOKED: {
    'zh-CN': 'Token 已被吊销',
    'en-US': 'Token has been revoked',
  },
  INVALID_REFRESH_TOKEN: {
    'zh-CN': '无效的 Refresh Token',
    'en-US': 'Invalid refresh token',
  },
  // Article
  ARTICLE_NOT_FOUND: {
    'zh-CN': '文章不存在',
    'en-US': 'Article not found',
  },
  // Media
  FILE_NOT_FOUND: {
    'zh-CN': '文件不存在',
    'en-US': 'File not found',
  },
  UNSUPPORTED_FILE_TYPE: {
    'zh-CN': '不支持的文件类型',
    'en-US': 'Unsupported file type',
  },
  FILE_TOO_LARGE: {
    'zh-CN': '文件大小超过限制',
    'en-US': 'File size exceeds limit',
  },
  // Plugin
  PLUGIN_NOT_FOUND: {
    'zh-CN': '插件不存在',
    'en-US': 'Plugin not found',
  },
  ROLE_NOT_FOUND: {
    'zh-CN': '角色不存在',
    'en-US': 'Role not found',
  },
}

/**
 * 获取翻译
 */
export function t(code: string, locale: Locale = 'zh-CN'): string {
  return messages[code]?.[locale] ?? messages[code]?.['zh-CN'] ?? code
}

/**
 * 从请求中解析语言偏好
 */
export function resolveLocale(acceptLanguage?: string, queryLang?: string): Locale {
  // 1. 查询参数优先
  if (queryLang === 'en' || queryLang === 'en-US') return 'en-US'
  if (queryLang === 'zh' || queryLang === 'zh-CN') return 'zh-CN'

  // 2. Accept-Language 头
  if (acceptLanguage?.includes('en')) return 'en-US'

  // 3. 默认中文
  return 'zh-CN'
}

export type { Locale }
