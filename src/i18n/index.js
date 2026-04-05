// 多语言支持模块
import { getConfig } from '../core/config.js';

// 内置中文语言包
const ZH_CN = {
  // 通用
  'common.success': '操作成功',
  'common.error': '操作失败',
  'common.not_found': '未找到',
  'common.unauthorized': '未授权',
  'common.forbidden': '权限不足',
  'common.validation_error': '参数校验失败',
  'common.server_error': '服务器内部错误',
  'common.too_many_requests': '请求过于频繁',
  'common.invalid_format': '数据格式错误',
  'common.file_too_large': '文件超出大小限制',

  // 认证
  'auth.login_success': '登录成功',
  'auth.login_failed': '用户名或密码错误',
  'auth.register_success': '注册成功',
  'auth.register_disabled': '注册功能已关闭',
  'auth.user_exists': '用户名或邮箱已存在',
  'auth.password_changed': '密码修改成功',
  'auth.password_wrong': '原密码错误',
  'auth.password_too_short': '新密码至少6位',
  'auth.token_expired': '登录已过期，请重新登录',
  'auth.token_invalid': '无效的登录凭证',
  'auth.please_login': '请先登录',

  // 文章
  'article.created': '文章创建成功',
  'article.updated': '文章更新成功',
  'article.deleted': '文章删除成功',
  'article.not_found': '文章不存在',

  // 分类
  'category.created': '分类创建成功',
  'category.updated': '分类更新成功',
  'category.deleted': '分类删除成功',
  'category.exists': '分类已存在',

  // 会员
  'member.checkin_success': '签到成功',
  'member.checkin_done': '今日已签到',
  'member.level_up': '恭喜升级',
  'member.points_insufficient': '积分不足',
  'member.message_read': '已读',
  'member.all_read': '全部已读',

  // 询价
  'inquiry.created': '询价提交成功',
  'inquiry.replied': '回复成功',

  // 评论
  'comment.created': '评论提交成功',
  'comment.approved': '评论已通过',
  'comment.rejected': '评论已拒绝',

  // 媒体
  'media.uploaded': '上传成功',
  'media.deleted': '删除成功',

  // 配置
  'config.saved': '配置保存成功',

  // 前台
  'page.not_found': '页面不存在',
  'domain.unauthorized': '域名未授权',
};

// 内置英文语言包
const EN_US = {
  'common.success': 'Success',
  'common.error': 'Error',
  'common.not_found': 'Not found',
  'common.unauthorized': 'Unauthorized',
  'common.forbidden': 'Forbidden',
  'common.validation_error': 'Validation error',
  'common.server_error': 'Internal server error',
  'common.too_many_requests': 'Too many requests',
  'common.invalid_format': 'Invalid format',
  'common.file_too_large': 'File too large',

  'auth.login_success': 'Login successful',
  'auth.login_failed': 'Invalid username or password',
  'auth.register_success': 'Registration successful',
  'auth.register_disabled': 'Registration is disabled',
  'auth.user_exists': 'Username or email already exists',
  'auth.password_changed': 'Password changed',
  'auth.password_wrong': 'Current password is wrong',
  'auth.password_too_short': 'Password must be at least 6 characters',
  'auth.token_expired': 'Session expired, please login again',
  'auth.token_invalid': 'Invalid token',
  'auth.please_login': 'Please login first',

  'article.created': 'Article created',
  'article.updated': 'Article updated',
  'article.deleted': 'Article deleted',
  'article.not_found': 'Article not found',

  'category.created': 'Category created',
  'category.updated': 'Category updated',
  'category.deleted': 'Category deleted',
  'category.exists': 'Category already exists',

  'member.checkin_success': 'Check-in successful',
  'member.checkin_done': 'Already checked in today',
  'member.level_up': 'Congratulations on level up!',
  'member.points_insufficient': 'Insufficient points',
  'member.message_read': 'Marked as read',
  'member.all_read': 'All marked as read',

  'inquiry.created': 'Inquiry submitted',
  'inquiry.replied': 'Reply sent',

  'comment.created': 'Comment submitted',
  'comment.approved': 'Comment approved',
  'comment.rejected': 'Comment rejected',

  'media.uploaded': 'Uploaded',
  'media.deleted': 'Deleted',

  'config.saved': 'Configuration saved',

  'page.not_found': 'Page not found',
  'domain.unauthorized': 'Domain not authorized',
};

const LANGUAGES = {
  'zh-CN': ZH_CN,
  'en-US': EN_US,
};

/**
 * 获取翻译
 * @param {string} key - 翻译键名
 * @param {string} lang - 语言代码
 * @param {object} vars - 替换变量 {name: 'xxx'}
 * @returns {string}
 */
export function t(key, lang = 'zh-CN', vars = {}) {
  const pack = LANGUAGES[lang] || LANGUAGES['zh-CN'];
  let text = pack[key] || LANGUAGES['zh-CN'][key] || key;

  // 变量替换
  for (const [k, v] of Object.entries(vars)) {
    text = text.replace(`{${k}}`, v);
  }
  return text;
}

/**
 * 获取语言包
 */
export function getLangPack(lang = 'zh-CN') {
  return LANGUAGES[lang] || LANGUAGES['zh-CN'];
}

/**
 * 获取支持的语言列表
 */
export function getSupportedLanguages() {
  return Object.keys(LANGUAGES).map(code => ({
    code,
    name: code === 'zh-CN' ? '简体中文' : 'English',
  }));
}

/**
 * 语言中间件
 * 从 Accept-Language header 或 query param 读取语言
 */
export function i18nMiddleware(req, res, next) {
  const lang = req.query.lang
    || req.headers['x-lang']
    || req.headers['accept-language']?.split(',')[0]?.trim()
    || 'zh-CN';

  // 验证并规范化
  req.lang = LANGUAGES[lang] ? lang : 'zh-CN';

  // 挂载 t 函数
  req.t = (key, vars) => t(key, req.lang, vars);

  next();
}

export default { t, getLangPack, getSupportedLanguages, i18nMiddleware, LANGUAGES };
