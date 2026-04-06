// 缓存中间件 — 内存缓存 + HTTP 缓存头
import NodeCache from 'node-cache';
import type { Request, Response, NextFunction, RequestHandler } from 'express';

// 内存缓存实例（TTL 默认 5 分钟）
const cache = new NodeCache({ stdTTL: 300, checkperiod: 60 });

/**
 * API 响应缓存中间件
 */
export function apiCache(ttl: number = 300, keyGenerator: ((req: Request) => string) | null = null): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    // 仅缓存 GET 请求
    if (req.method !== 'GET') return next();

    const key = keyGenerator ? keyGenerator(req) : `api:${req.originalUrl}`;

    const cached = cache.get(key);
    if (cached) {
      res.set('X-Cache', 'HIT');
      return res.json(cached);
    }

    // 拦截 res.json
    const originalJson = res.json.bind(res);
    res.json = ((data: unknown) => {
      cache.set(key, data, ttl);
      res.set('X-Cache', 'MISS');
      return originalJson(data);
    }) as Response['json'];

    next();
  };
}

/**
 * HTTP 缓存头中间件
 */
export function httpCache(maxAge: number = 3600): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET') return next();

    // 静态资源长缓存
    if (req.path.match(/\.(css|js|png|jpg|jpeg|gif|svg|ico|woff2?|ttf|eot)$/)) {
      res.set('Cache-Control', `public, max-age=${maxAge * 24}, immutable`);
    }
    // API 短缓存
    else if (req.path.startsWith('/api/')) {
      res.set('Cache-Control', `private, max-age=0, no-cache`);
    }
    // 页面中等缓存
    else {
      res.set('Cache-Control', `public, max-age=${maxAge}`);
    }

    next();
  };
}

/**
 * 清除缓存
 */
export function clearCache(pattern?: string): number {
  if (pattern) {
    const keys = cache.keys().filter((k) => k.includes(pattern));
    keys.forEach((k) => cache.del(k));
    return keys.length;
  }
  cache.flushAll();
  return -1;
}

/**
 * 获取缓存统计
 */
export function getCacheStats(): NodeCache.Stats {
  return cache.getStats();
}

export default { apiCache, httpCache, clearCache, getCacheStats };
