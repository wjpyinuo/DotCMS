// 输入校验测试
import { describe, it } from 'node:test';
import assert from 'node:assert';

// 常用校验函数
function isEmail(str) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str);
}

function isPhone(str) {
  return /^1[3-9]\d{9}$/.test(str);
}

function isSlug(str) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(str);
}

function isUUID(str) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
}

function isStrongPassword(str) {
  return str.length >= 8 && /[a-z]/.test(str) && /[A-Z]/.test(str) && /\d/.test(str);
}

function sanitizeHTML(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

function isURL(str) {
  try {
    new URL(str);
    return true;
  } catch {
    return false;
  }
}

describe('输入校验', () => {
  describe('邮箱校验', () => {
    it('有效邮箱', () => {
      assert.ok(isEmail('user@example.com'));
      assert.ok(isEmail('test.user+tag@domain.co'));
    });

    it('无效邮箱', () => {
      assert.ok(!isEmail('not-an-email'));
      assert.ok(!isEmail('@example.com'));
      assert.ok(!isEmail('user@'));
      assert.ok(!isEmail(''));
    });
  });

  describe('手机号校验', () => {
    it('有效手机号', () => {
      assert.ok(isPhone('13800138000'));
      assert.ok(isPhone('15912345678'));
      assert.ok(isPhone('19900001111'));
    });

    it('无效手机号', () => {
      assert.ok(!isPhone('12345678901'));  // 12开头
      assert.ok(!isPhone('1380013800'));   // 10位
      assert.ok(!isPhone('138001380001')); // 12位
      assert.ok(!isPhone('abc'));
    });
  });

  describe('Slug 校验', () => {
    it('有效 slug', () => {
      assert.ok(isSlug('hello-world'));
      assert.ok(isSlug('my-article-123'));
      assert.ok(isSlug('test'));
    });

    it('无效 slug', () => {
      assert.ok(!isSlug('Hello-World'));   // 大写
      assert.ok(!isSlug('-leading'));       // 前导连字符
      assert.ok(!isSlug('trailing-'));      // 尾部连字符
      assert.ok(!isSlug('has spaces'));     // 空格
      assert.ok(!isSlug('has_underscore')); // 下划线
    });
  });

  describe('UUID 校验', () => {
    it('有效 UUID', () => {
      assert.ok(isUUID('550e8400-e29b-41d4-a716-446655440000'));
      assert.ok(isUUID('6ba7b810-9dad-11d1-80b4-00c04fd430c8'));
    });

    it('无效 UUID', () => {
      assert.ok(!isUUID('not-a-uuid'));
      assert.ok(!isUUID('550e8400-e29b-41d4-a716'));
    });
  });

  describe('密码强度', () => {
    it('强密码', () => {
      assert.ok(isStrongPassword('Abc12345'));
      assert.ok(isStrongPassword('MyP@ssw0rd'));
    });

    it('弱密码', () => {
      assert.ok(!isStrongPassword('short'));        // 太短
      assert.ok(!isStrongPassword('alllowercase')); // 无大写无数字
      assert.ok(!isStrongPassword('ALLUPPERCASE')); // 无小写无数字
      assert.ok(!isStrongPassword('12345678'));     // 无字母
    });
  });

  describe('HTML 转义', () => {
    it('转义特殊字符', () => {
      assert.strictEqual(sanitizeHTML('<script>alert("xss")</script>'), '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    });

    it('转义 & 符号', () => {
      assert.strictEqual(sanitizeHTML('A & B'), 'A &amp; B');
    });

    it('转义引号', () => {
      assert.strictEqual(sanitizeHTML("it's"), 'it&#x27;s');
    });

    it('安全文本不变', () => {
      assert.strictEqual(sanitizeHTML('Hello World'), 'Hello World');
    });
  });

  describe('URL 校验', () => {
    it('有效 URL', () => {
      assert.ok(isURL('https://example.com'));
      assert.ok(isURL('http://localhost:3000/path'));
    });

    it('无效 URL', () => {
      assert.ok(!isURL('not-a-url'));
      assert.ok(!isURL('example.com'));
    });
  });
});
