// 安全中间件单元测试
import { describe, it } from 'node:test';
import assert from 'node:assert';

import {
  securityHeaders,
  corsPolicy,
  apiRateLimiter,
  strictRateLimiter,
  securityAudit,
} from '../src/middleware/security.js';

describe('安全中间件', () => {
  describe('securityHeaders()', () => {
    it('返回一个函数（Express 中间件）', () => {
      const middleware = securityHeaders();
      assert.strictEqual(typeof middleware, 'function');
    });
  });

  describe('corsPolicy()', () => {
    it('返回一个函数（Express 中间件）', () => {
      const middleware = corsPolicy();
      assert.strictEqual(typeof middleware, 'function');
    });
  });

  describe('apiRateLimiter()', () => {
    it('返回一个函数（Express 中间件）', () => {
      const middleware = apiRateLimiter();
      assert.strictEqual(typeof middleware, 'function');
    });
  });

  describe('strictRateLimiter()', () => {
    it('返回一个函数（Express 中间件）', () => {
      const middleware = strictRateLimiter();
      assert.strictEqual(typeof middleware, 'function');
    });
  });

  describe('securityAudit()', () => {
    it('返回一个函数（Express 中间件）', () => {
      const middleware = securityAudit();
      assert.strictEqual(typeof middleware, 'function');
    });

    it('正常请求通过（不触发可疑检测）', (_, done) => {
      const middleware = securityAudit();
      const req = {
        method: 'GET',
        path: '/api/articles',
        ip: '127.0.0.1',
        headers: { 'user-agent': 'Mozilla/5.0' },
      };
      const _res = {};
      middleware(req, _res, () => {
        // next() 被调用说明通过
        done();
      });
    });

    it('检测扫描器路径', (_, done) => {
      const middleware = securityAudit();
      const req = {
        method: 'GET',
        path: '/.env',
        ip: '10.0.0.1',
        headers: { 'user-agent': 'scanner' },
      };
      const _res = {};
      // 安全审计只记录日志，不阻断请求
      middleware(req, _res, () => {
        done();
      });
    });

    it('检测空 User-Agent', (_, done) => {
      const middleware = securityAudit();
      const req = {
        method: 'GET',
        path: '/api/test',
        ip: '10.0.0.1',
        headers: {},
      };
      const _res = {};
      middleware(req, _res, () => {
        done();
      });
    });
  });
});
