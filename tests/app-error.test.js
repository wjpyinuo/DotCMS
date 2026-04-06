// 统一错误类测试 — 直接导入实际模块
import { describe, it } from 'node:test';
import assert from 'node:assert';

import { AppError } from '../src/core/app-error.js';

describe('AppError 统一错误类', () => {
  it('创建基本错误', () => {
    const err = new AppError('出错了', 400, 'BAD_REQUEST');
    assert.strictEqual(err.message, '出错了');
    assert.strictEqual(err.statusCode, 400);
    assert.strictEqual(err.code, 'BAD_REQUEST');
    assert.strictEqual(err.name, 'AppError');
    assert.ok(err instanceof Error);
    assert.ok(err instanceof AppError);
  });

  it('默认 500 状态码', () => {
    const err = new AppError('内部错误');
    assert.strictEqual(err.statusCode, 500);
    assert.strictEqual(err.code, 'INTERNAL_ERROR');
  });

  it('badRequest 工厂方法', () => {
    const err = AppError.badRequest('参数无效', { field: 'name' });
    assert.strictEqual(err.statusCode, 400);
    assert.strictEqual(err.message, '参数无效');
    assert.deepStrictEqual(err.data, { field: 'name' });
  });

  it('unauthorized 工厂方法', () => {
    const err = AppError.unauthorized();
    assert.strictEqual(err.statusCode, 401);
    assert.strictEqual(err.code, 'UNAUTHORIZED');
  });

  it('forbidden 工厂方法', () => {
    const err = AppError.forbidden('需要管理员权限');
    assert.strictEqual(err.statusCode, 403);
    assert.strictEqual(err.message, '需要管理员权限');
  });

  it('notFound 工厂方法', () => {
    const err = AppError.notFound('文章不存在');
    assert.strictEqual(err.statusCode, 404);
    assert.strictEqual(err.code, 'NOT_FOUND');
  });

  it('conflict 工厂方法', () => {
    const err = AppError.conflict('用户名已存在');
    assert.strictEqual(err.statusCode, 409);
  });

  it('tooManyRequests 工厂方法', () => {
    const err = AppError.tooManyRequests();
    assert.strictEqual(err.statusCode, 429);
  });

  it('business 自定义业务错误码', () => {
    const err = AppError.business('CUSTOM_ERROR', '自定义错误', { extra: 1 });
    assert.strictEqual(err.code, 'CUSTOM_ERROR');
    assert.strictEqual(err.statusCode, 400);
    assert.deepStrictEqual(err.data, { extra: 1 });
  });

  it('weakPassword 工厂方法', () => {
    const err = AppError.weakPassword();
    assert.strictEqual(err.code, 'WEAK_PASSWORD');
    assert.ok(err.message.includes('密码'));
  });

  it('tokenExpired 工厂方法', () => {
    const err = AppError.tokenExpired();
    assert.strictEqual(err.statusCode, 401);
    assert.strictEqual(err.code, 'TOKEN_EXPIRED');
  });

  it('csrfInvalid 工厂方法', () => {
    const err = AppError.csrfInvalid();
    assert.strictEqual(err.statusCode, 403);
    assert.strictEqual(err.code, 'CSRF_INVALID');
  });

  it('错误包含堆栈信息', () => {
    const err = new AppError('test', 400);
    assert.ok(err.stack);
    assert.ok(err.stack.includes('AppError'));
  });
});
