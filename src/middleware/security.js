/**
 * 安全中间件集合
 *
 * 统一提供：
 * 1. 安全响应头 (Helmet 配置)
 * 2. CORS 策略
 * 3. API 限流
 * 4. CSRF 防护
 * 5. 请求体大小限制
 */
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { AppError } from '../core/app-error.js';

/**
 * 安全响应头
 * - 移除 X-Powered-By
 * - 设置严格的 CSP（生产环境）
 * - 开启 HSTS
 */
export function securityHeaders() {
  const IS_PROD = process.env.NODE_ENV === 'production';

  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: IS_PROD
          ? ["'self'"]  // 生产环境禁止 inline/eval
          : ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
        styleSrc: ["'self'", "'unsafe-inline'"], // CSS 仍需 inline（Element Plus 等）
        imgSrc: ["'self'", "data:", "https:"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        connectSrc: ["'self'", "ws:", "wss:"],
        frameSrc: ["'none'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: IS_PROD ? [] : null,
      },
    },
    hsts: IS_PROD ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false,
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: false,
    crossOriginResourcePolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });
}

/**
 * CORS 策略
 * - 生产环境：必须配置 CORS_ORIGIN
 * - 开发环境：允许本地开发端口
 */
export function corsPolicy() {
  const origins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map(s => s.trim())
    : (process.env.NODE_ENV === 'production'
        ? []  // 生产未配置则禁止跨域
        : ['http://localhost:3000', 'http://localhost:5173']);

  return cors({
    origin: origins.length > 0 ? origins : false,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400, // 预检缓存 24h
  });
}

/**
 * 全局 API 限流
 */
export function apiRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000, // 15 分钟
    max: Number(process.env.RATE_LIMIT_MAX) || 200,
    standardHeaders: true,
    legacyHeaders: false,
    message: { code: 429, message: '请求过于频繁，请稍后再试' },
    keyGenerator: (req) => req.ip,
  });
}

/**
 * 敏感接口限流（登录、注册、短信）
 */
export function strictRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15, // 15 次/15 分钟
    standardHeaders: true,
    legacyHeaders: false,
    message: { code: 429, message: '操作过于频繁，请稍后再试' },
  });
}

/**
 * CSRF 防护 — 双重校验 Origin + Referer
 */
export function csrfProtection(req, res, next) {
  if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) {
    const origin = req.headers.origin;
    const referer = req.headers.referer;
    const siteUrl = process.env.SITE_URL;

    if (siteUrl) {
      // 有 Origin 头时检查 Origin
      if (origin && !origin.startsWith(siteUrl)) {
        throw AppError.forbidden('来源不合法');
      }
      // 无 Origin 有 Referer 时检查 Referer
      if (!origin && referer && !referer.startsWith(siteUrl)) {
        throw AppError.forbidden('来源不合法');
      }
    }
  }
  next();
}
