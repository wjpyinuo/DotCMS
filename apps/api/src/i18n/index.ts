/**
 * i18n 多语言支持
 */
const ZH_CN: Record<string, string> = {
  'common.success': '操作成功', 'common.error': '操作失败', 'common.not_found': '未找到',
  'common.unauthorized': '未授权', 'common.forbidden': '权限不足',
  'common.server_error': '服务器内部错误', 'common.too_many_requests': '请求过于频繁',
  'auth.login_success': '登录成功', 'auth.login_failed': '用户名或密码错误',
  'auth.register_success': '注册成功', 'auth.register_disabled': '注册功能已关闭',
  'auth.user_exists': '用户名或邮箱已存在', 'auth.token_expired': '登录已过期',
  'article.created': '文章创建成功', 'article.updated': '文章更新成功',
  'article.deleted': '文章删除成功', 'article.not_found': '文章不存在',
  'category.created': '分类创建成功', 'category.deleted': '分类删除成功',
  'member.checkin_success': '签到成功', 'member.checkin_done': '今日已签到',
  'inquiry.created': '询价提交成功', 'comment.created': '评论提交成功',
  'media.uploaded': '上传成功', 'config.saved': '配置保存成功',
  'page.not_found': '页面不存在', 'domain.unauthorized': '域名未授权',
}

const EN_US: Record<string, string> = {
  'common.success': 'Success', 'common.error': 'Error', 'common.not_found': 'Not found',
  'common.unauthorized': 'Unauthorized', 'common.forbidden': 'Forbidden',
  'common.server_error': 'Internal server error', 'common.too_many_requests': 'Too many requests',
  'auth.login_success': 'Login successful', 'auth.login_failed': 'Invalid credentials',
  'article.created': 'Article created', 'article.deleted': 'Article deleted',
  'page.not_found': 'Page not found',
}

const LANGUAGES: Record<string, Record<string, string>> = { 'zh-CN': ZH_CN, 'en-US': EN_US }

export function t(key: string, lang = 'zh-CN', vars: Record<string, string> = {}): string {
  const pack = LANGUAGES[lang] || ZH_CN
  let text = pack[key] || ZH_CN[key] || key
  for (const [k, v] of Object.entries(vars)) text = text.replace(`{${k}}`, v)
  return text
}

export function getSupportedLanguages() {
  return [{ code: 'zh-CN', name: '简体中文' }, { code: 'en-US', name: 'English' }]
}

export function getLangPack(lang = 'zh-CN') {
  return LANGUAGES[lang] || ZH_CN
}
