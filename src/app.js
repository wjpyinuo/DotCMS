import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import compression from 'compression';
import nunjucks from 'nunjucks';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import rateLimit from 'express-rate-limit';

import { logger } from './utils/logger.js';
import { checkInstallation } from './core/installer/check.js';
import { domainGuard } from './core/security/domain.js';
import { i18nMiddleware } from './i18n/index.js';
import { httpCache } from './middleware/cache.js';
import { startCleanupScheduler } from './core/jobs/cleanup.js';
import { createServer } from 'http';
import { apiRouter } from './api/routes/index.js';
import { templateRouter } from './core/template/router.js';
import { WebSocketServer } from './core/websocket.js';
import { errorHandler } from './api/middleware/error.js';
import prisma from './database/prisma/client.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const app = express();
const PORT = process.env.PORT || 3000;

// ========== 全局中间件 ==========
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      imgSrc: ["'self'", "data:", "blob:", "https:"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      connectSrc: ["'self'", "ws:", "wss:"],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: false,
  crossOriginResourcePolicy: false,
  originAgentCluster: false,
  hsts: false,
}));

// 强制移除可能残留的安全头（HTTP 非可信源下会导致浏览器升级 HTTPS）
app.use((req, res, next) => {
  res.removeHeader('Cross-Origin-Opener-Policy');
  res.removeHeader('Cross-Origin-Embedder-Policy');
  res.removeHeader('Cross-Origin-Resource-Policy');
  res.removeHeader('Origin-Agent-Cluster');
  next();
});
// CORS — 限制来源
const corsOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map(s => s.trim())
  : true; // 未配置时允许全部（开发模式）
app.use(cors({
  origin: corsOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
// 日志（生产环境记录到文件，开发环境彩色输出）
if (process.env.NODE_ENV === 'production') {
  app.use(morgan('combined', { stream: { write: (msg) => logger.info(msg.trim()) } }));
} else {
  app.use(morgan('dev'));
}

// 多语言
app.use(i18nMiddleware);

// HTTP 缓存头
app.use(httpCache(3600));

// 静态文件
app.use('/uploads', express.static(path.join(ROOT, 'uploads')));
app.use('/admin', express.static(path.join(ROOT, 'admin/dist')));
app.use('/templates', express.static(path.join(ROOT, 'templates')));

// API 限流
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { code: 429, message: '请求过于频繁，请稍后再试' },
});
app.use('/api/', apiLimiter);

// CSRF 防护 — 校验 Origin（非浏览器请求无 Origin 头，自动放行）
app.use('/api/', (req, res, next) => {
  if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) {
    const origin = req.headers.origin;
    const siteUrl = process.env.SITE_URL;
    // 仅当同时满足：有 Origin 头 + 配置了 SITE_URL + Origin 不匹配时拦截
    if (origin && siteUrl && !origin.startsWith(siteUrl)) {
      return res.status(403).json({ code: 403, message: '来源不合法' });
    }
  }
  next();
});

// ========== 模板引擎 ==========
const templateDir = path.join(ROOT, 'templates');
const njkEnv = nunjucks.configure(templateDir, {
  autoescape: true,
  express: app,
  noCache: process.env.NODE_ENV !== 'production',
});

// 自定义 Nunjucks 过滤器
njkEnv.addFilter('date', function(dateObj, format) {
  if (!dateObj) return '';
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  if (isNaN(d.getTime())) return '';
  const YYYY = d.getFullYear();
  const MM = String(d.getMonth() + 1).padStart(2, '0');
  const DD = String(d.getDate()).padStart(2, '0');
  const HH = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return (format || 'YYYY-MM-DD')
    .replace('YYYY', YYYY).replace('MM', MM).replace('DD', DD)
    .replace('HH', HH).replace('mm', mm).replace('ss', ss);
});

njkEnv.addFilter('truncate', function(str, len) {
  if (!str) return '';
  len = len || 100;
  return str.length > len ? str.slice(0, len) + '...' : str;
});

app.set('view engine', 'njk');

// ========== 安装检查 + 域名守卫 ==========
app.use(async (req, res, next) => {
  // 安装页面跳过检查
  if (req.path.startsWith('/install')) return next();

  // 静态资源跳过检查
  if (req.path.startsWith('/uploads') || req.path.match(/\.(css|js|png|jpg|svg|ico|woff2?)$/)) {
    return next();
  }

  const installed = await checkInstallation();
  if (!installed) {
    return res.redirect('/install');
  }

  // 域名绑定检查
  const allowed = await domainGuard(req.hostname);
  if (!allowed) {
    return res.status(403).send('域名未授权');
  }

  next();
});

// ========== SEO 重定向中间件 ==========
app.use(async (req, res, next) => {
  try {
    const redirect = await prisma.redirect.findFirst({
      where: { source: req.path, isActive: true },
    });
    if (redirect) {
      await prisma.redirect.update({
        where: { id: redirect.id },
        data: { hitCount: { increment: 1 } },
      });
      return res.redirect(redirect.statusCode, redirect.target);
    }
  } catch {}
  next();
});

// ========== 路由 ==========
app.use('/api', apiRouter);

// 安装向导页面（挂载在 /install，API 在 /api/install）
import { installerRouter as installerPage } from './core/installer/index.js';
app.use('/install', installerPage);
app.use('/', templateRouter);

// 后台 SPA 入口
app.get('/admin', (req, res) => {
  res.sendFile(path.join(ROOT, 'admin/dist/index.html'));
});
app.get('/admin/*', (req, res) => {
  res.sendFile(path.join(ROOT, 'admin/dist/index.html'));
});

// ========== 错误处理 ==========
app.use(errorHandler);

// ========== WebSocket 支持（客服实时通信） ==========
const httpServer = createServer(app);
httpServer.timeout = 30000;        // 30s 请求超时
httpServer.keepAliveTimeout = 65000; // keep-alive 超时
const wsServer = new WebSocketServer(httpServer);

// 将 WebSocket 实例挂到 app 上，供路由使用
app.set('wsServer', wsServer);

// ========== 启动 ==========
httpServer.listen(PORT, async () => {
  logger.info(`🏗️  WebBuilder CMS 启动成功 - http://localhost:${PORT}`);
  logger.info(`📊 后台管理 - http://localhost:${PORT}/admin`);

  // 初始化额外数据表
  try {
    await prisma.$executeRaw`CREATE TABLE IF NOT EXISTS SocialAccount (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId TEXT NOT NULL,
      provider TEXT NOT NULL,
      openId TEXT NOT NULL,
      unionId TEXT DEFAULT '',
      nickname TEXT DEFAULT '',
      avatar TEXT DEFAULT '',
      rawData TEXT DEFAULT '{}',
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(provider, openId)
    )`;

    await prisma.$executeRaw`CREATE TABLE IF NOT EXISTS SmsLog (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT NOT NULL,
      templateKey TEXT DEFAULT '',
      content TEXT DEFAULT '',
      status TEXT DEFAULT 'sent',
      messageId TEXT DEFAULT '',
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    )`;

    await prisma.$executeRaw`CREATE TABLE IF NOT EXISTS Session (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      data TEXT DEFAULT '{}',
      expiresAt DATETIME NOT NULL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    )`;

    logger.info('✅ 数据表初始化完成');
  } catch (err) {
    logger.warn('数据表初始化警告:', err.message);
  }

  // 启动定时清理任务
  startCleanupScheduler();
});

// 优雅关闭
process.on('SIGTERM', async () => {
  logger.info('收到 SIGTERM，正在关闭...');
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.info('收到 SIGINT，正在关闭...');
  await prisma.$disconnect();
  process.exit(0);
});

export default app;
