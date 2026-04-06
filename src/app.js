/**
 * WebBuilder CMS - 主入口
 *
 * 启动流程：
 * 1. 加载环境变量
 * 2. 初始化 Express + 中间件链
 * 3. 注册路由
 * 4. 启动 HTTP 服务 + WebSocket
 * 5. 执行后台任务
 */
import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import morgan from 'morgan';
import nunjucks from 'nunjucks';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { createServer } from 'http';

import { logger } from './utils/logger.js';
import { AppError } from './core/app-error.js';
import { checkInstallation } from './core/installer/check.js';
import { domainGuard } from './core/security/domain.js';
import { startCleanupScheduler } from './core/jobs/cleanup.js';
import { WebSocketServer } from './core/websocket.js';
import { apiRouter } from './api/routes/index.js';
import { templateRouter } from './core/template/router.js';
import { errorHandler } from './api/middleware/error.js';
import { httpCache } from './middleware/cache.js';
import { i18nMiddleware } from './i18n/index.js';
import {
  securityHeaders,
  corsPolicy,
  apiRateLimiter,
  csrfProtection,
} from './middleware/security.js';
import prisma from './database/prisma/client.js';
import { cache } from './core/cache/index.js';
import { eventBus, Events } from './core/events.js';
import { queue, registerBuiltinJobs } from './core/queue/index.js';
import { container } from './core/container/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const app = express();
const PORT = process.env.PORT || 3000;

// ================================================================
// 第一层：安全基座（最先挂载）
// ================================================================
app.use(securityHeaders());
app.use(corsPolicy());

// ================================================================
// 第二层：请求解析
// ================================================================
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// 请求日志
if (process.env.NODE_ENV === 'production') {
  app.use(morgan('combined', {
    stream: { write: (msg) => logger.info(msg.trim()) },
    skip: (req) => req.path.match(/\.(css|js|png|jpg|svg|ico|woff2?)$/),
  }));
} else {
  app.use(morgan('dev'));
}

// ================================================================
// 第三层：业务中间件
// ================================================================
app.use(i18nMiddleware);
app.use(httpCache(3600));

// 静态文件（在安全检查之前，避免不必要的数据库查询）
app.use('/uploads', express.static(path.join(ROOT, 'uploads'), { maxAge: '7d' }));
app.use('/admin', express.static(path.join(ROOT, 'admin/dist'), { maxAge: '1d' }));
app.use('/templates', express.static(path.join(ROOT, 'templates'), { maxAge: '1d' }));

// API 限流
app.use('/api/', apiRateLimiter);

// CSRF 防护（仅对 API 生效）
app.use('/api/', csrfProtection);

// ================================================================
// 第四层：模板引擎
// ================================================================
const templateDir = path.join(ROOT, 'templates');
const njkEnv = nunjucks.configure(templateDir, {
  autoescape: true,
  express: app,
  noCache: process.env.NODE_ENV !== 'production',
});

// 自定义过滤器
njkEnv.addFilter('date', function (dateObj, format) {
  if (!dateObj) return '';
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  if (isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return (format || 'YYYY-MM-DD')
    .replace('YYYY', d.getFullYear())
    .replace('MM', pad(d.getMonth() + 1))
    .replace('DD', pad(d.getDate()))
    .replace('HH', pad(d.getHours()))
    .replace('mm', pad(d.getMinutes()))
    .replace('ss', pad(d.getSeconds()));
});

njkEnv.addFilter('truncate', (str, len) => {
  if (!str) return '';
  return str.length > (len || 100) ? str.slice(0, len) + '...' : str;
});

app.set('view engine', 'njk');

// ================================================================
// 第五层：安装检查 + 域名守卫
// ================================================================
app.use(async (req, res, next) => {
  // 安装页面 + 静态资源跳过检查
  if (req.path.startsWith('/install')) return next();
  if (req.path.match(/\.(css|js|png|jpg|jpeg|gif|svg|ico|woff2?|ttf|eot)$/)) {
    return next();
  }

  try {
    const installed = await checkInstallation();
    if (!installed) {
      return res.redirect('/install');
    }

    const allowed = await domainGuard(req.hostname);
    if (!allowed) {
      return res.status(403).send('域名未授权');
    }

    next();
  } catch (err) {
    next(err);
  }
});

// ================================================================
// 第六层：SEO 重定向
// ================================================================
app.use(async (req, res, next) => {
  if (!req.path.startsWith('/api/')) {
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
    } catch { /* 静默 */ }
  }
  next();
});

// ================================================================
// 路由注册
// ================================================================
// API 路由
app.use('/api', apiRouter);

// 安装向导
import { installerRouter } from './core/installer/index.js';
app.use('/install', installerRouter);

// 前台模板路由
app.use('/', templateRouter);

// 后台 SPA
app.get('/admin', (_req, res) => {
  res.sendFile(path.join(ROOT, 'admin/dist/index.html'));
});
app.get('/admin/*', (_req, res) => {
  res.sendFile(path.join(ROOT, 'admin/dist/index.html'));
});

// ================================================================
// 全局错误处理
// ================================================================
app.use(errorHandler);

// ================================================================
// 启动 HTTP + WebSocket
// ================================================================
const httpServer = createServer(app);
httpServer.timeout = 30_000;
httpServer.keepAliveTimeout = 65_000;

const wsServer = new WebSocketServer(httpServer);
app.set('wsServer', wsServer);

// ================================================================
// 服务启动
// ================================================================
httpServer.listen(PORT, async () => {
  logger.info(`🏗️  Qidot CMS 启动成功 - http://localhost:${PORT}`);
  logger.info(`📊 后台管理 - http://localhost:${PORT}/admin`);
  logger.info(`🔧 环境: ${process.env.NODE_ENV || 'development'}`);
  logger.info(`💾 数据库: MySQL`);

  // 初始化缓存系统
  await cache.init();

  // 注册服务容器
  container.instance('db', prisma);
  container.instance('events', eventBus);
  container.instance('cache', cache);

  // 注册队列处理器并启动
  registerBuiltinJobs();
  queue.start();

  // 注册事件监听器（业务解耦）
  registerEventListeners();

  // 启动定时清理任务
  startCleanupScheduler();

  logger.info(`🚀 所有子系统就绪`);
});

// ================================================================
// 事件监听器（模块间解耦通信）
// ================================================================
function registerEventListeners() {
  // 用户注册 → 发送欢迎消息
  eventBus.on(Events.USER_REGISTERED, async ({ user }) => {
    try {
      await prisma.message.create({
        data: {
          userId: user.id,
          title: '欢迎注册！',
          content: `欢迎 ${user.nickname}，您的账号已创建成功。`,
          type: 'system',
        },
      });
    } catch (err) {
      logger.error('注册欢迎消息失败:', err.message);
    }
  });

  // 文章删除 → 清除相关缓存
  eventBus.on(Events.ARTICLE_DELETED, async ({ record }) => {
    await cache.delete(`article:${record.id}`);
    await cache.delete('sitemap');
  });

  // 配置更新 → 清除配置缓存
  eventBus.on(Events.CONFIG_UPDATED, async () => {
    const { clearConfigCache } = await import('./core/config.js');
    clearConfigCache();
  });

  logger.debug(`事件监听器已注册: ${eventBus.getEventInfo().length} 个事件`);
}

// ================================================================
// 优雅关闭
// ================================================================
const shutdown = async (signal) => {
  logger.info(`收到 ${signal}，正在优雅关闭...`);

  // 停止队列消费者
  queue.stop();

  // 关闭 HTTP
  httpServer.close(() => {
    logger.info('HTTP 服务已关闭');
  });

  // 断开数据库
  await prisma.$disconnect();
  logger.info('数据库连接已断开');

  process.exit(0);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// 未捕获异常
process.on('uncaughtException', (err) => {
  logger.error('未捕获异常:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  logger.error('未处理的 Promise 拒绝:', reason);
});

export default app;
