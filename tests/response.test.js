// 统一响应格式测试
import { describe, it } from 'node:test';
import assert from 'node:assert';

// 内联实现
function success(data = null, message = 'success') {
  return { code: 0, message, data };
}

function fail(message = '操作失败', code = 400) {
  return { code, message, data: null };
}

function paginate(list, total, page = 1, pageSize = 20) {
  return {
    code: 0,
    message: 'success',
    data: {
      list,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    },
  };
}

describe('统一响应格式', () => {
  describe('success', () => {
    it('返回成功响应', () => {
      const res = success({ id: 1 });
      assert.strictEqual(res.code, 0);
      assert.strictEqual(res.message, 'success');
      assert.deepStrictEqual(res.data, { id: 1 });
    });

    it('支持自定义消息', () => {
      const res = success(null, '创建成功');
      assert.strictEqual(res.message, '创建成功');
    });

    it('无数据时 data 为 null', () => {
      const res = success();
      assert.strictEqual(res.data, null);
    });
  });

  describe('fail', () => {
    it('返回错误响应', () => {
      const res = fail('参数错误', 400);
      assert.strictEqual(res.code, 400);
      assert.strictEqual(res.message, '参数错误');
      assert.strictEqual(res.data, null);
    });

    it('默认 400 状态码', () => {
      const res = fail();
      assert.strictEqual(res.code, 400);
    });
  });

  describe('paginate', () => {
    it('返回分页响应', () => {
      const items = [{ id: 1 }, { id: 2 }];
      const res = paginate(items, 50, 1, 20);
      assert.strictEqual(res.code, 0);
      assert.strictEqual(res.data.list.length, 2);
      assert.strictEqual(res.data.pagination.total, 50);
      assert.strictEqual(res.data.pagination.totalPages, 3);
    });

    it('计算总页数正确', () => {
      const res = paginate([], 45, 1, 20);
      assert.strictEqual(res.data.pagination.totalPages, 3);
    });

    it('刚好整除', () => {
      const res = paginate([], 40, 1, 20);
      assert.strictEqual(res.data.pagination.totalPages, 2);
    });

    it('空数据', () => {
      const res = paginate([], 0, 1, 20);
      assert.strictEqual(res.data.pagination.totalPages, 0);
    });

    it('最后一页', () => {
      const res = paginate([], 45, 3, 20);
      assert.strictEqual(res.data.pagination.page, 3);
    });
  });
});
