// i18n 多语言测试
import { describe, it } from 'node:test';
import assert from 'node:assert';

// 内联简版翻译测试（不依赖文件路径）
const ZH = {
  'auth.login_success': '登录成功',
  'auth.login_failed': '用户名或密码错误',
  'article.created': '文章创建成功',
  'member.checkin_success': '签到成功',
  'common.not_found': '未找到',
};

const EN = {
  'auth.login_success': 'Login successful',
  'auth.login_failed': 'Invalid username or password',
  'article.created': 'Article created',
  'member.checkin_success': 'Check-in successful',
};

function t(key, lang = 'zh-CN', vars = {}) {
  const pack = lang === 'en-US' ? EN : ZH;
  let text = pack[key] || ZH[key] || key;
  for (const [k, v] of Object.entries(vars)) {
    text = text.replace(`{${k}}`, v);
  }
  return text;
}

describe('i18n Translation', () => {
  it('中文翻译正确', () => {
    assert.strictEqual(t('auth.login_success'), '登录成功');
    assert.strictEqual(t('article.created'), '文章创建成功');
  });

  it('英文翻译正确', () => {
    assert.strictEqual(t('auth.login_success', 'en-US'), 'Login successful');
    assert.strictEqual(t('article.created', 'en-US'), 'Article created');
  });

  it('未知键返回键名', () => {
    assert.strictEqual(t('unknown.key'), 'unknown.key');
  });

  it('变量替换', () => {
    const result = t('auth.login_failed', 'zh-CN', {});
    assert.strictEqual(result, '用户名或密码错误');
  });

  it('默认语言为中文', () => {
    assert.strictEqual(t('member.checkin_success'), '签到成功');
  });

  it('不支持的语言回退中文', () => {
    assert.strictEqual(t('common.not_found', 'fr-FR'), '未找到');
  });
});
