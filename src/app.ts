/**
 * Qidot WebBuilder CMS — 主入口（TypeScript 增强版）
 * 
 * 启动流程：
 * 1. 加载环境变量
 * 2. 初始化缓存系统（Redis / 内存自动选择）
 * 3. 初始化 Express + 完整中间件链
 * 4. 注册 API 文档（OpenAPI）
 * 5. 注册路由（公开 → 用户 → 管理）
 * 6. 启动 HTTP + WebSocket
 * 7. 执行后台任务
 */

import dotenv from 'dotenv';
dotenv.config();

// ================================================================
// 启动安全校验 — 生产环境强制要求安全配置
// ================================================================

function validateSecurityConfig(): void {
  const IS_PROD = process.env.NODE_ENV === 'production';
  const errors: string[] = [];

  const weakSecrets = [
    'change-me', 'changeme', 'secret', 'password', '123456',
    'change-me-to-a-random-string', 'default', 'test',
  ];

  const jwtSecret = process.env.JWT_SECRET || '';
  if (!jwtSecret) {
    errors.push('JWT_SECRET 环境变量未设置');
  } else if (IS_PROD && (jwtSecret.length < 32 || weakSecrets.some(w => jwtSecret.toLowerCase().includes(w)))) {
    errors.push('JWT_SECRET 强度不足：生产环境要求 ≥32 字符且不含常见弱密码');
  }

  const encKey = process.env.ENCRYPTION_KEY || '';
  if (!encKey) {
    errors.push('ENCRYPTION_KEY 环境变量未设置');
  } else if (IS_PROD && (encKey.length < 32 || weakSecrets.some(w => encKey.toLowerCase().includes(w)))) {
    errors.push('ENCRYPTION_KEY 强度不足：生产环境要求 ≥32 字符且不含常见弱密码');
  }

  if (!process.env.DATABASE_URL) {
    errors.push('DATABASE_URL 环境变量未设置');
  }

  if (IS_PROD && !process.env.CORS_ORIGIN) {
    logger.warn('[Security] 生产环境未设置 CORS_ORIGIN，CORS 将拒绝所有跨域请求');
  }

  if (errors.length > 0) {
    logger.error('[Security] 启动校验失败:');
    errors.forEach(e => logger.error(`  ❌ ${e}`));
    process.exit(1);
  }
}

// 先校验再加载其他模块
validateSecurityConfig();

import express from 'express';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import morgan from 'morgan';
import nunjucks from 'nunjucks';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { createServer } from 'node:http';

import { logger } from './utils/logger';
import { initCache, getCache } from './core/cache/index';
import { eventBus, hooks, HookEvents } from './core/events';
import { queue, registerBuiltinJobs } from './core/queue/index';
import { container } from './core/container/index';
import { csrfGuard, csrfTokenEndpoint } from './middleware/csrf';
import { getSpec, registerDefaultDocs } from './core/openapi';
import { graphqlEndpoint } from './core/graphql/index';
import { initRichText } from './services/richText.service';

// 旧模块（保留引用，逐步迁移）
import { checkInstallation } from './core/installer/check';
import { domainGuard } from './core/security/domain';
import { startCleanupScheduler, stopCleanupScheduler } from './core/jobs/cleanup';
import { WebSocketServer } from './core/websocket';
import { apiRouter } from './api/routes/index';
import { templateRouter } from './core/template/router';
import { errorHandler } from './api/middleware/error';
import { httpCache } from './middleware/cache';
import { i18nMiddleware } from './i18n/index';
import prisma from './database/prisma/client';
import {
  securityHeaders,
  corsPolicy,
  apiRateLimiter,
  securityAudit,
} from './middleware/security';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
let httpServer: ReturnType<typeof createServer> | null = null;

// ================================================================
// 引导启动
// ================================================================

async function bootstrap(): Promise<void> {
  // 第零层：缓存系统
  logger.info('[Bootstrap] 初始化缓存系统...');
  const cacheDriver = await initCache();
  logger.info(`[Bootstrap] 缓存驱动: ${cacheDriver.driverType}`);

  // 注册服务容器
  container.instance('db', prisma);
  container.instance('events', eventBus);
  container.instance('hooks', hooks);
  container.instance('cache', cacheDriver);
  container.instance('queue', queue);

  // 注册 OpenAPI 文档
  registerDefaultDocs();

  // 初始化富文本处理
  initRichText();

  // ================================================================
  // 第一层：安全基座（最先挂载）
  // ================================================================
  app.use(securityHeaders());
  app.use(corsPolicy());
  app.use(securityAudit());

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
      stream: { write: (msg: string) => logger.info(msg.trim()) },
      skip: (req) => Boolean(req.path.match(/\.(css|js|png|jpg|svg|ico|woff2?)$/)),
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

  // CSRF 防护（同步令牌模式）
  app.use('/api/', csrfGuard());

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
  njkEnv.addFilter('date', (dateObj: Date | string, format?: string) => {
    if (!dateObj) return '';
    const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return (format || 'YYYY-MM-DD')
      .replace('YYYY', String(d.getFullYear()))
      .replace('MM', pad(d.getMonth() + 1))
      .replace('DD', pad(d.getDate()))
      .replace('HH', pad(d.getHours()))
      .replace('mm', pad(d.getMinutes()))
      .replace('ss', pad(d.getSeconds()));
  });

  njkEnv.addFilter('truncate', (str: string, len?: number) => {
    if (!str) return '';
    return str.length > (len || 100) ? str.slice(0, len) + '...' : str;
  });

  app.set('view engine', 'njk');

  // ================================================================
  // 第五层：安装检查 + 域名守卫（带缓存，避免每次请求查 DB）
  // ================================================================

  // 安装状态缓存（60秒有效）
  let _installedCache: { value: boolean; at: number } | null = null;
  const INSTALLED_CACHE_TTL = 60_000;

  async function checkInstallationCached(): Promise<boolean> {
    const now = Date.now();
    if (_installedCache && now - _installedCache.at < INSTALLED_CACHE_TTL) {
      return _installedCache.value;
    }
    const value = await checkInstallation();
    _installedCache = { value, at: now };
    return value;
  }

  // 域名白名单缓存（5分钟有效）
  const _domainCache: Map<string, { value: boolean; at: number }> = new Map();
  const DOMAIN_CACHE_TTL = 5 * 60_000;

  async function domainGuardCached(hostname: string): Promise<boolean> {
    const now = Date.now();
    const cached = _domainCache.get(hostname);
    if (cached && now - cached.at < DOMAIN_CACHE_TTL) {
      return cached.value;
    }
    const value = await domainGuard(hostname);
    _domainCache.set(hostname, { value, at: now });
    // 防止内存泄漏
    if (_domainCache.size > 100) {
      for (const [k, v] of _domainCache) {
        if (now - v.at > DOMAIN_CACHE_TTL) _domainCache.delete(k);
      }
    }
    return value;
  }

  app.use(async (req, res, next) => {
    if (req.path.startsWith('/install')) return next();
    if (req.path.match(/\.(css|js|png|jpg|jpeg|gif|svg|ico|woff2?|ttf|eot)$/)) {
      return next();
    }

    try {
      const installed = await checkInstallationCached();
      if (!installed) return res.redirect('/install');

      const allowed = await domainGuardCached(req.hostname);
      if (!allowed) return res.status(403).send('域名未授权');

      next();
    } catch (err) {
      next(err);
    }
  });

  // ================================================================
  // 第六层：SEO 重定向（带缓存）
  // ================================================================

  // 重定向缓存（5 分钟有效）
  const redirectCache = new Map<string, { target: string; statusCode: number }>();
  let redirectCacheAt = 0;
  const REDIRECT_CACHE_TTL = 5 * 60_000;

  const MAX_REDIRECT_CACHE = 2000; // 最多缓存 2000 条重定向

  async function getCachedRedirect(source: string) {
    const now = Date.now();
    if (now - redirectCacheAt > REDIRECT_CACHE_TTL) {
      redirectCache.clear();
      try {
        const redirects = await prisma.redirect.findMany({
          where: { isActive: true },
          select: { source: true, target: true, statusCode: true },
          take: MAX_REDIRECT_CACHE, // 限制查询量
          orderBy: { updatedAt: 'desc' },
        });
        for (const r of redirects) {
          redirectCache.set(r.source, { target: r.target, statusCode: r.statusCode });
        }
      } catch (err) {
        logger.error('[Redirect] 缓存刷新失败:', (err as Error).message);
        // 失败时延长 TTL 避免每个请求都重试 DB
        redirectCacheAt = now;
        return null;
      }
      redirectCacheAt = now;
    }
    return redirectCache.get(source) ?? null;
  }

  app.use(async (req, res, next) => {
    if (!req.path.startsWith('/api/')) {
      try {
        const redirect = await getCachedRedirect(req.path);
        if (redirect) {
          // 异步更新 hitCount，不阻塞响应
          prisma.redirect.updateMany({
            where: { source: req.path, isActive: true },
            data: { hitCount: { increment: 1 } },
          }).catch(() => {});
          return res.redirect(redirect.statusCode, redirect.target);
        }
      } catch { /* 静默 */ }
    }
    next();
  });

  // ================================================================
  // 路由注册
  // ================================================================

  // CSRF 令牌端点
  app.get('/api/csrf-token', csrfTokenEndpoint());

  // GraphQL 端点
  app.use(graphqlEndpoint());

  // OpenAPI 规范端点
  app.get('/api/openapi.json', (_req, res) => {
    res.json(getSpec());
  });

  // Swagger UI（开发环境）
  if (process.env.NODE_ENV !== 'production') {
    try {
      const { default: swaggerUi } = await import('swagger-ui-express');
      app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(getSpec(), {
        customSiteTitle: 'Qidot CMS API 文档',
        customCss: '.swagger-ui .topbar { display: none }',
      }));
      logger.info('[API] Swagger UI: /api/docs');
    } catch {
      logger.warn('[API] swagger-ui-express 未安装，跳过 Swagger UI');
    }
  }

  // API 路由
  app.use('/api', apiRouter);

  // 安装向导
  const { installerRouter } = await import('./core/installer/index.js');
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
  const server = createServer(app);
  httpServer = server;
  server.timeout = 30_000;
  server.keepAliveTimeout = 65_000;

  const wsServer = new WebSocketServer(server);
  app.set('wsServer', wsServer);

  // ================================================================
  // 注册队列处理器
  // ================================================================
  registerBuiltinJobs(queue);

  // 定时缓存清理
  queue.register('cache:config-cleanup', async () => {
    const cache = getCache();
    const keys = await cache.keys('config:*');
    for (const key of keys) {
      await cache.delete(key);
    }
  }, 1);

  // ================================================================
  // 事件监听器
  // ================================================================
  registerEventListeners();

  // ================================================================
  // 服务启动
  // ================================================================
  server.listen(PORT, async () => {
    logger.info(`🏗️  Qidot CMS v2.1.0 启动成功 - http://localhost:${PORT}`);
    logger.info(`📊 后台管理 - http://localhost:${PORT}/admin`);
    logger.info(`📚 API 文档 - http://localhost:${PORT}/api/docs`);
    logger.info(`🔧 环境: ${process.env.NODE_ENV || 'development'}`);
    logger.info(`💾 数据库: MySQL`);
    logger.info(`🗄️  缓存: ${cacheDriver.driverType.toUpperCase()}`);

    // 启动队列
    queue.start();

    // 启动清理任务
    startCleanupScheduler();

    // 加载插件
    await loadPlugins();

    logger.info(`🚀 所有子系统就绪`);
  });
}

// ================================================================
// 事件监听器
// ================================================================

function registerEventListeners(): void {
  // 用户注册 → 欢迎消息
  eventBus.on(HookEvents.USER_REGISTER, async (data: { user: { id: string; nickname: string } }) => {
    try {
      await prisma.message.create({
        data: {
          userId: data.user.id,
          title: '欢迎注册！',
          content: `欢迎 ${data.user.nickname}，您的账号已创建成功。`,
          type: 'system',
        },
      });
    } catch (err) {
      logger.error('注册欢迎消息失败:', (err as Error).message);
    }
  });

  // 文章删除 → 清除缓存
  eventBus.on(HookEvents.ARTICLE_DELETE, async (data: { record: { id: string } }) => {
    const cache = getCache();
    await cache.delete(`article:${data.record.id}`);
    await cache.delete('sitemap');
  });

  // 配置更新 → 清除配置缓存
  eventBus.on(HookEvents.SYSTEM_CONFIG_UPDATE, async () => {
    const cache = getCache();
    const keys = await cache.keys('config:*');
    for (const key of keys) {
      await cache.delete(key);
    }
  });

  logger.debug(`[EventBus] 监听器已注册: ${eventBus.getEventInfo().length} 个事件`);
}

// ================================================================
// 插件加载
// ================================================================

async function loadPlugins(): Promise<void> {
  const fs = await import('node:fs');
  const pluginsDir = path.join(ROOT, 'src', 'plugins');

  if (!fs.existsSync(pluginsDir)) return;

  const entries = fs.readdirSync(pluginsDir, { withFileTypes: true });

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;

    const pluginDir = path.join(pluginsDir, entry.name);
    const manifestPath = path.join(pluginDir, 'plugin.json');

    if (!fs.existsSync(manifestPath)) continue;

    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
      const mainPath = path.join(pluginDir, manifest.main || 'index.js');

      if (!fs.existsSync(mainPath)) continue;

      const plugin = await import(mainPath);
      if (plugin.default && typeof plugin.default.install === 'function') {
        const pluginCtx = {
          hook: <T>(event: string, id: string, handler: (data: T, ctx: unknown) => Promise<T>, priority?: number) => {
            hooks.register(event, id, handler, priority);
          },
          trigger: async <T>(event: string, data: T, ctx?: unknown) => {
            return hooks.trigger(event, data, ctx as Record<string, unknown>);
          },
          logger: console,
          prisma,
          config: {
            get: async (key: string, defaultValue?: string) => {
              const cache = getCache();
              return cache.remember(`config:${key}`, 300, async () => {
                const cfg = await prisma.systemConfig.findUnique({ where: { key } });
                return cfg?.value ?? defaultValue ?? null;
              });
            },
            set: async (key: string, value: string) => {
              const cache = getCache();
              await cache.delete(`config:${key}`);
              await prisma.systemConfig.upsert({
                where: { key },
                update: { value, updatedAt: new Date() },
                create: { key, value, group: key.split('.')[0] || 'general' },
              });
            },
          },
        };

        await plugin.default.install(pluginCtx);
        logger.info(`[Plugin] 已加载: ${manifest.name} v${manifest.version}`);
      }
    } catch (err) {
      logger.error(`[Plugin] 加载失败: ${entry.name}`, err);
    }
  }
}

// ================================================================
// 优雅关闭
// ================================================================

const shutdown = async (signal: string): Promise<void> => {
  logger.info(`收到 ${signal}，正在优雅关闭...`);

  // 停止队列
  queue.stop();
  // 停止清理调度器
  stopCleanupScheduler();

  // 关闭 HTTP
  httpServer?.close(() => {
    logger.info('HTTP 服务已关闭');
  });

  // 关闭缓存
  const cache = getCache();
  await cache.close();

  // 断开数据库
  await prisma.$disconnect();
  logger.info('数据库连接已断开');

  process.exit(0);
};

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

process.on('uncaughtException', (err) => {
  logger.error('未捕获异常:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  logger.error('未处理的 Promise 拒绝:', reason);
});

// ================================================================
// 启动
// ================================================================

bootstrap().catch((err) => {
  logger.error('启动失败:', err);
  process.exit(1);
});

export default app;
