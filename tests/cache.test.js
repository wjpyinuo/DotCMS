// 缓存系统测试
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import NodeCache from 'node-cache';

describe('缓存系统', () => {
  describe('MemoryCacheDriver 行为', () => {
    let store;

    before(() => {
      store = new NodeCache({ stdTTL: 60, checkperiod: 10, useClones: true });
    });

    after(() => {
      store.close();
    });

    it('设置和获取缓存', () => {
      store.set('key1', 'value1');
      assert.strictEqual(store.get('key1'), 'value1');
    });

    it('不存在的键返回 undefined', () => {
      assert.strictEqual(store.get('nonexistent'), undefined);
    });

    it('删除缓存', () => {
      store.set('to-delete', 'val');
      store.del('to-delete');
      assert.strictEqual(store.get('to-delete'), undefined);
    });

    it('清空所有缓存', () => {
      store.set('a', 1);
      store.set('b', 2);
      store.flushAll();
      assert.strictEqual(store.keys().length, 0);
    });

    it('覆盖已有键', () => {
      store.set('key', 'old');
      store.set('key', 'new');
      assert.strictEqual(store.get('key'), 'new');
    });

    it('缓存对象深拷贝', () => {
      const obj = { a: 1, b: { c: 2 } };
      store.set('obj', obj);
      const retrieved = store.get('obj');
      obj.b.c = 999;
      assert.strictEqual(retrieved.b.c, 2);
    });

    it('TTL 过期后返回 undefined', (_, done) => {
      store.set('expire-me', 'val', 1); // 1 秒 TTL
      setTimeout(() => {
        assert.strictEqual(store.get('expire-me'), undefined);
        done();
      }, 1100);
    });

    it('keys() 列出所有键', () => {
      store.flushAll();
      store.set('x', 1);
      store.set('y', 2);
      assert.deepStrictEqual(store.keys().sort(), ['x', 'y']);
    });

    it('批量操作', () => {
      store.flushAll();
      store.mset([
        { key: 'a', val: 1 },
        { key: 'b', val: 2 },
        { key: 'c', val: 3 },
      ]);
      const vals = store.mget(['a', 'b', 'c']);
      assert.strictEqual(vals.a, 1);
      assert.strictEqual(vals.b, 2);
      assert.strictEqual(vals.c, 3);
    });
  });
});
