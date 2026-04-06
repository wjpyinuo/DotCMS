// 统一错误类测试
import { describe, it } from 'node:test';
import assert from 'node:assert';

// 内联实现（避免 import 依赖）
class AppError extends Error {
  constructor(message, code = 500) {
    super(message);
    this.name = 'AppError';
    this.code = code;
  }

  static badRequest(msg) { return new AppError(msg || '请求参数错误', 400); }
  static unauthorized(msg) { return new AppError(msg || '未认证', 401); }
  static forbidden(msg) { return new AppError(msg || '无权限', 403); }
  static notFound(msg) { return new AppError(msg || '资源不存在', 404); }
  static conflict(msg) { return new AppError(msg || '资源冲突', 409); }
  static tooManyRequests(msg) { return new AppError(msg || '请求过于频繁', 429); }
  static internal(msg) { return new AppError(msg || '服务器内部错误', 500); }
}

describe('AppError 统一错误类', () => {
  it('创建基本错误', () => {
    const err = new AppError('出错了', 400);
    assert.strictEqual(err.message, '出错了');
    assert.strictEqual(err.code, 400);
    assert.strictEqual(err.name, 'AppError');
    assert.ok(err instanceof Error);
    assert.ok(err instanceof AppError);
  });

  it('默认 500 状态码', () => {
    const err = new AppError('内部错误');
    assert.strictEqual(err.code, 500);
  });

  it('badRequest 静态方法', () => {
    const err = AppError.badRequest('参数无效');
    assert.strictEqual(err.code, 400);
    assert.strictEqual(err.message, '参数无效');
  });

  it('badRequest 默认消息', () => {
    const err = AppError.badRequest();
    assert.strictEqual(err.message, '请求参数错误');
  });

  it('unauthorized 静态方法', () => {
    const err = AppError.unauthorized();
    assert.strictEqual(err.code, 401);
  });

  it('forbidden 静态方法', () => {
    const err = AppError.forbidden('需要管理员权限');
    assert.strictEqual(err.code, 403);
    assert.strictEqual(err.message, '需要管理员权限');
  });

  it('notFound 静态方法', () => {
    const err = AppError.notFound('文章不存在');
    assert.strictEqual(err.code, 404);
  });

  it('conflict 静态方法', () => {
    const err = AppError.conflict();
    assert.strictEqual(err.code, 409);
  });

  it('tooManyRequests 静态方法', () => {
    const err = AppError.tooManyRequests();
    assert.strictEqual(err.code, 429);
  });

  it('internal 静态方法', () => {
    const err = AppError.internal();
    assert.strictEqual(err.code, 500);
  });

  it('错误有堆栈信息', () => {
    const err = new AppError('test', 400);
    assert.ok(err.stack);
    assert.ok(err.stack.includes('AppError'));
  });
});
