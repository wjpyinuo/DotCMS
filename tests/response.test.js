// 统一响应格式测试 — 直接导入实际模块
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { success, paginate } from '../src/utils/response.js';

describe('统一响应格式', () => {
  describe('success()', () => {
    it('返回标准成功响应', () => {
      const res = success({ id: 1 });
      assert.strictEqual(res.code, 0);
      assert.strictEqual(res.message, '操作成功');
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

  describe('paginate()', () => {
    it('返回分页响应', () => {
      const items = [{ id: 1 }, { id: 2 }];
      const res = paginate(items, 50, 1, 20);
      assert.strictEqual(res.code, 0);
      assert.ok(res.data);
      assert.strictEqual(res.data.list.length, 2);
      assert.strictEqual(res.data.pagination.total, 50);
      assert.strictEqual(res.data.pagination.totalPages, 3);
    });

    it('计算总页数正确 (45条/20)', () => {
      const res = paginate([], 45, 1, 20);
      assert.strictEqual(res.data.pagination.totalPages, 3);
    });

    it('刚好整除 (40条/20)', () => {
      const res = paginate([], 40, 1, 20);
      assert.strictEqual(res.data.pagination.totalPages, 2);
    });

    it('空数据', () => {
      const res = paginate([], 0, 1, 20);
      assert.strictEqual(res.data.pagination.totalPages, 0);
    });

    it('边界值：1条数据', () => {
      const res = paginate([{ id: 1 }], 1, 1, 20);
      assert.strictEqual(res.data.pagination.totalPages, 1);
    });
  });
});
