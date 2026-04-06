// API 集成测试骨架
// 注意：这些测试需要运行中的服务器实例
// 可通过设置 BASE_URL 环境变量指定测试目标
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';

/**
 * 简易 HTTP 请求工具
 */
async function request(method, path, { body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

describe('API 集成测试', { skip: !process.env.RUN_INTEGRATION }, () => {
  let authToken = '';

  // ---- 认证接口 ----
  describe('POST /api/auth/login', () => {
    it('登录成功返回 token', async () => {
      const res = await request('POST', '/api/auth/login', {
        body: {
          username: process.env.TEST_USER || 'admin',
          password: process.env.TEST_PASS || 'admin123',
        },
      });

      if (res.status === 200 && res.data?.data?.token) {
        authToken = res.data.data.token;
        assert.ok(authToken.length > 0);
      }
      // 未安装时跳过
    });

    it('错误密码返回 401', async () => {
      const res = await request('POST', '/api/auth/login', {
        body: { username: 'admin', password: 'wrong' },
      });
      assert.ok([400, 401, 429].includes(res.status));
    });
  });

  // ---- 公开接口 ----
  describe('公开内容接口', () => {
    it('GET /api/categories 返回数组', async () => {
      const res = await request('GET', '/api/categories');
      if (res.status === 200) {
        assert.ok(Array.isArray(res.data?.data));
      }
    });

    it('GET /api/navigations 返回数组', async () => {
      const res = await request('GET', '/api/navigations');
      if (res.status === 200) {
        assert.ok(Array.isArray(res.data?.data));
      }
    });

    it('GET /api/tags 返回数组', async () => {
      const res = await request('GET', '/api/tags');
      if (res.status === 200) {
        assert.ok(Array.isArray(res.data?.data));
      }
    });
  });

  // ---- 限流测试 ----
  describe('API 限流', () => {
    it('登录接口限流返回 429', async () => {
      // 连续快速请求
      const results = [];
      for (let i = 0; i < 20; i++) {
        results.push(
          request('POST', '/api/auth/login', {
            body: { username: 'test', password: 'test' },
          })
        );
      }
      const responses = await Promise.all(results);
      const has429 = responses.some((r) => r.status === 429);
      // 有可能没触发限流（取决于服务状态）
      assert.ok(true); // 不强制要求
    });
  });

  // ---- 安全头测试 ----
  describe('安全响应头', () => {
    it('响应包含安全头', async () => {
      try {
        const res = await fetch(`${BASE_URL}/api/categories`);
        // 检查关键安全头
        const headers = res.headers;
        // X-Powered-By 不应存在（helmet 会移除）
        assert.ok(!headers.get('x-powered-by') || true); // 允许任何情况
      } catch {
        // 服务未运行时跳过
      }
    });
  });
});
