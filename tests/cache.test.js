// 缓存中间件测试
import { describe, it } from 'node:test';
import assert from 'node:assert';

// 简化版缓存测试
class SimpleCache {
  constructor() { this.store = new Map(); }
  set(key, value, ttl = 300) {
    this.store.set(key, { value, expire: Date.now() + ttl * 1000 });
  }
  get(key) {
    const item = this.store.get(key);
    if (!item) return undefined;
    if (Date.now() > item.expire) { this.store.delete(key); return undefined; }
    return item.value;
  }
  del(key) { this.store.delete(key); }
  flush() { this.store.clear(); }
  keys() { return [...this.store.keys()]; }
  has(key) { return this.get(key) !== undefined; }
}

describe('Cache', () => {
  it('设置和获取缓存', () => {
    const cache = new SimpleCache();
    cache.set('key1', 'value1');
    assert.strictEqual(cache.get('key1'), 'value1');
  });

  it('不存在的键返回 undefined', () => {
    const cache = new SimpleCache();
    assert.strictEqual(cache.get('nonexistent'), undefined);
  });

  it('缓存过期后返回 undefined', () => {
    const cache = new SimpleCache();
    cache.set('key1', 'value1', 0); // 立即过期
    // 等一小段时间
    const start = Date.now();
    while (Date.now() - start < 10) {} // 等 10ms
    assert.strictEqual(cache.get('key1'), undefined);
  });

  it('删除缓存', () => {
    const cache = new SimpleCache();
    cache.set('key1', 'value1');
    cache.del('key1');
    assert.strictEqual(cache.get('key1'), undefined);
  });

  it('清空所有缓存', () => {
    const cache = new SimpleCache();
    cache.set('a', 1);
    cache.set('b', 2);
    cache.flush();
    assert.strictEqual(cache.keys().length, 0);
  });

  it('列出所有键', () => {
    const cache = new SimpleCache();
    cache.set('x', 1);
    cache.set('y', 2);
    assert.deepStrictEqual(cache.keys().sort(), ['x', 'y']);
  });

  it('覆盖已有键', () => {
    const cache = new SimpleCache();
    cache.set('key', 'old');
    cache.set('key', 'new');
    assert.strictEqual(cache.get('key'), 'new');
  });
});
