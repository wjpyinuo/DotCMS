/**
 * Qidot CMS — CSRF 同步令牌防护
 * 
 * 实现 Synchronizer Token Pattern（OWASP 推荐）：
 * 1. 每次页面加载时生成随机 CSRF 令牌
 * 2. 令牌存入服务端 Session/缓存
 * 3. 客户端通过隐藏字段或 Header 提交令牌
 * 4. 服务端校验令牌一致性
 * 
 * 防护能力：
 * - 跨站请求伪造（CSRF）
 * - 重放攻击（令牌带过期时间）
 * - 会话固定攻击（每个 Session 独立令牌）
 */

import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../core/app-error';
import { getCache } from '../core/cache/index';

const TOKEN_LENGTH = 32;
const TOKEN_TTL = 3600; // 1 小时

/**
 * 生成 CSRF 令牌
 */
export function generateCsrfToken(): string {
  return randomBytes(TOKEN_LENGTH).toString('hex');
}

/**
 * 获取或创建 CSRF 令牌（供路由调用）
 * 前端通过 GET /api/csrf-token 获取
 */
export async function getOrCreateCsrfToken(sessionId: string): Promise<string> {
  const cache = getCache();
  const cacheKey = `csrf:${sessionId}`;

  const existing = await cache.get<string>(cacheKey);
  if (existing) return existing;

  const token = generateCsrfToken();
  await cache.set(cacheKey, token, TOKEN_TTL);
  return token;
}

/**
 * 校验 CSRF 令牌
 */
async function verifyCsrfToken(sessionId: string, token: string): Promise<boolean> {
  if (!token || !sessionId) return false;

  const cache = getCache();
  const cacheKey = `csrf:${sessionId}`;
  const stored = await cache.get<string>(cacheKey);

  if (!stored) return false;

  try {
    // 用 timingSafeEqual 防止时序攻击
    const a = Buffer.from(stored, 'hex');
    const b = Buffer.from(token, 'hex');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/**
 * 从请求中提取 Session ID
 * 优先级：cookie session > authorization token hash > ip+ua hash
 */
function getSessionId(req: Request): string {
  // 如果有 cookie session
  const cookieSession = req.cookies?.['qidot.sid'];
  if (cookieSession) return `cookie:${cookieSession}`;

  // 如果有 JWT token，用其签名部分作为 ID
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    // 取 token 的最后 32 字符作为 session 标识
    return `jwt:${token.slice(-32)}`;
  }

  // 降级：IP + User-Agent
  const ua = req.headers['user-agent'] || '';
  return `anon:${req.ip}:${ua.slice(0, 32)}`;
}

/**
 * CSRF 中间件
 * 对 POST/PUT/DELETE/PATCH 请求校验令牌
 */
export function csrfGuard() {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    // 跳过安全方法
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      return next();
    }

    // 跳过公开 API（可配置）
    const skipPaths = ['/api/auth/login', '/api/auth/register', '/api/sms/'];
    if (skipPaths.some(p => req.path.startsWith(p))) {
      return next();
    }

    // 从 Header 或 Body 中提取令牌
    const token =
      req.headers['x-csrf-token'] as string ||
      req.body?._csrf ||
      req.query._csrf as string;

    if (!token) {
      return next(AppError.csrfInvalid());
    }

    const sessionId = getSessionId(req);
    const valid = await verifyCsrfToken(sessionId, token);

    if (!valid) {
      return next(AppError.csrfInvalid());
    }

    // 一次性使用：校验后轮换令牌（防重放）
    const cache = getCache();
    const newToken = generateCsrfToken();
    await cache.set(`csrf:${sessionId}`, newToken, TOKEN_TTL);

    next();
  };
}

/**
 * CSRF 令牌端点中间件
 * GET /api/csrf-token → 返回当前会话的 CSRF 令牌
 */
export function csrfTokenEndpoint() {
  return async (req: Request, res: Response): Promise<void> => {
    const sessionId = getSessionId(req);
    const token = await getOrCreateCsrfToken(sessionId);

    res.json({
      code: 200,
      message: 'ok',
      data: { token, expiresIn: TOKEN_TTL },
    });
  };
}
