// 响应工具测试
import { describe, it } from 'node:test';
import assert from 'node:assert';

// 模拟 response 工具
function success(data, message = '操作成功') {
  return { code: 0, message, data };
}

function paginate(data, total, page = 1, pageSize = 20) {
  return {
    code: 0,
    data,
    pagination: {
      total,
      page: Number(page),
      pageSize: Number(pageSize),
      totalPages: Math.ceil(total / Number(pageSize)),
    },
  };
}

describe('Response Utils', () => {
  it('success() 返回标准格式', () => {
    const res = success({ id: 1 });
    assert.strictEqual(res.code, 0);
    assert.strictEqual(res.message, '操作成功');
    assert.deepStrictEqual(res.data, { id: 1 });
  });

  it('success() 支持自定义消息', () => {
    const res = success(null, '创建成功');
    assert.strictEqual(res.message, '创建成功');
  });

  it('paginate() 计算分页正确', () => {
    const res = paginate([1, 2, 3], 50, 1, 20);
    assert.strictEqual(res.pagination.total, 50);
    assert.strictEqual(res.pagination.page, 1);
    assert.strictEqual(res.pagination.pageSize, 20);
    assert.strictEqual(res.pagination.totalPages, 3);
  });

  it('paginate() 处理最后一页', () => {
    const res = paginate([1], 21, 2, 20);
    assert.strictEqual(res.pagination.totalPages, 2);
  });

  it('paginate() 空数据', () => {
    const res = paginate([], 0, 1, 20);
    assert.strictEqual(res.pagination.totalPages, 0);
  });
});
