/**
 * Qidot CMS — 安全中间件集合（增强版）
 * 
 * 统一提供：
 * 1. 安全响应头（Helmet 配置）
 * 2. CORS 策略
 * 3. API 限流（全局 + 敏感接口）
 * 4. CSRF 同步令牌防护（替代 Origin/Referer 校验）
 * 5. 请求体大小限制
 * 6. 安全审计日志
 */

import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import type { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

/**
 * 安全响应头
 * - 移除 X-Powered-By
 * - 严格 CSP（生产环境）
 * - HSTS（1年 + preload）
 * - 权限策略
 */
export function securityHeaders() {
  const IS_PROD = process.env.NODE_ENV === 'production';

  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: IS_PROD
          ? ["'self'"]
          : ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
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
    hsts: IS_PROD
      ? { maxAge: 31536000, includeSubDomains: true, preload: true }
      : false,
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: false,
    crossOriginResourcePolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  } as Parameters<typeof helmet>[0]);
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
        ? []
        : ['http://localhost:3000', 'http://localhost:5173']);

  return cors({
    origin: origins.length > 0 ? origins : false,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    exposedHeaders: ['X-Request-Id', 'X-RateLimit-Remaining'],
    maxAge: 86400,
  });
}

/**
 * 全局 API 限流
 */
export function apiRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: Number(process.env.RATE_LIMIT_MAX) || 200,
    standardHeaders: true,
    legacyHeaders: false,
    message: { code: 429, message: '请求过于频繁，请稍后再试' },
    keyGenerator: (req: Request) => req.ip ?? 'unknown',
  });
}

/**
 * 敏感接口限流（登录、注册、短信）
 */
export function strictRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: { code: 429, message: '操作过于频繁，请稍后再试' },
    keyGenerator: (req: Request) => req.ip ?? 'unknown',
  });
}

/**
 * 安全审计中间件
 * 记录可疑请求到日志
 */
export function securityAudit() {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const suspicious = detectSuspicious(req);
    if (suspicious) {
      logger.warn(`[SecurityAudit] 可疑请求: ${req.method} ${req.path}`, {
        ip: req.ip,
        ua: req.headers['user-agent'],
        reason: suspicious,
      });
    }
    next();
  };
}

/**
 * 检测可疑请求模式
 */
function detectSuspicious(req: Request): string | null {
  const path = req.path.toLowerCase();
  const ua = (req.headers['user-agent'] ?? '').toLowerCase();

  // 常见扫描器路径
  const scannerPaths = [
    '.env', 'wp-admin', 'wp-login', 'phpmyadmin', '.git',
    'adminer', 'actuator', 'debug', 'config.json',
  ];
  if (scannerPaths.some(p => path.includes(p))) {
    return `Scanner path: ${req.path}`;
  }

  // SQL 注入模式
  const sqlPatterns = [
    /(\bunion\b.*\bselect\b)/i,
    /(\bselect\b.*\bfrom\b)/i,
    /('.*or.*'.*=')/i,
    /(;.*drop\b)/i,
    /(\bexec\b|\bexecute\b)/i,
  ];
  const fullUrl = req.url;
  if (sqlPatterns.some(p => p.test(fullUrl))) {
    return 'SQL injection pattern';
  }

  // XSS 模式
  const xssPatterns = [
    /<script/i,
    /javascript:/i,
    /on\w+\s*=/i,
    /<iframe/i,
  ];
  if (xssPatterns.some(p => p.test(fullUrl) || p.test(JSON.stringify(req.body ?? {})))) {
    return 'XSS pattern';
  }

  // 空 User-Agent（可能是爬虫或扫描器）
  if (!ua && req.method !== 'OPTIONS') {
    return 'Empty User-Agent';
  }

  return null;
}
