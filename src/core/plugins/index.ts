// 插件系统核心 — 生命周期钩子 + Webhook
import prisma from '../../database/prisma/client.js';
import { logger } from '../../utils/logger.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ========== 生命周期钩子 ==========
const hooks = {};

/**
 * 注册钩子
 * @param {string} event - 事件名: article.create, article.update, article.delete, user.register, order.create 等
 * @param {string} pluginId - 插件标识
 * @param {Function} handler - 处理函数 async (data, context) => result
 * @param {number} priority - 优先级 (越小越先执行, 默认 10)
 */
export function hook(event, pluginId, handler, priority = 10) {
  if (!hooks[event]) hooks[event] = [];
  hooks[event].push({ pluginId, handler, priority });
  hooks[event].sort((a, b) => a.priority - b.priority);
  logger.info(`[Plugin] 钩子注册: ${event} <- ${pluginId}`);
}

/**
 * 触发钩子
 * @param {string} event - 事件名
 * @param {object} data - 事件数据
 * @param {object} context - 上下文 (req, user, prisma 等)
 * @returns {object} - 修改后的数据
 */
export async function trigger(event, data, context = {}) {
  const handlers = hooks[event];
  if (!handlers || handlers.length === 0) return data;

  let result = { ...data };
  for (const { pluginId, handler } of handlers) {
    try {
      const modified = await handler(result, { ...context, prisma });
      if (modified && typeof modified === 'object') {
        result = { ...result, ...modified };
      }
    } catch (err) {
      logger.error(`[Plugin] 钩子执行失败: ${event}/${pluginId}`, err);
    }
  }
  return result;
}

/**
 * 获取所有已注册钩子
 */
export function getHooks() {
  const result = {};
  for (const [event, handlers] of Object.entries(hooks)) {
    result[event] = handlers.map(h => ({
      pluginId: h.pluginId,
      priority: h.priority,
    }));
  }
  return result;
}

// ========== Webhook 系统 ==========
/**
 * 触发 Webhook
 * @param {string} event - 事件名
 * @param {object} payload - 数据
 */
export async function triggerWebhook(event, payload) {
  try {
    const webhooks = await prisma.$queryRaw`
      SELECT * FROM Webhook WHERE isActive = 1 AND events LIKE ${'%' + event + '%'}
    `.catch(() => []);

    if (!webhooks || webhooks.length === 0) return;

    const body = JSON.stringify({
      event,
      timestamp: new Date().toISOString(),
      data: payload,
    });

    for (const wh of webhooks) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);

        await fetch(wh.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Webhook-Event': event,
            'X-Webhook-Secret': wh.secret || '',
          },
          body,
          signal: controller.signal,
        });

        clearTimeout(timeout);
        logger.info(`[Webhook] 成功: ${event} -> ${wh.url}`);
      } catch (err) {
        logger.error(`[Webhook] 失败: ${event} -> ${wh.url}`, err.message);
      }
    }
  } catch (err) {
    logger.error('[Webhook] 查询失败', err);
  }
}

// ========== 插件加载器 ==========
const PLUGINS_DIR = path.resolve(__dirname, '..', '..', 'plugins');

export interface PluginContext {
  hook: <T>(event: string, id: string, handler: (data: T, ctx: unknown) => Promise<T>, priority?: number) => void;
  trigger: <T>(event: string, data: T, ctx?: unknown) => Promise<T>;
  logger: typeof import('../../utils/logger.js').logger;
  prisma: typeof import('../../database/prisma/client.js').default;
  config: {
    get: (key: string, defaultValue?: string) => Promise<string | null>;
    set: (key: string, value: string) => Promise<void>;
  };
}

/**
 * 加载所有已安装插件（上下文感知版）
 * @param ctx - 由 app.ts 传入的依赖上下文
 */
export async function loadPlugins(ctx?: PluginContext): Promise<void> {
  if (!fs.existsSync(PLUGINS_DIR)) {
    fs.mkdirSync(PLUGINS_DIR, { recursive: true });
    return;
  }

  // 如果没有传入上下，使用模块内部的 hook/trigger/prisma
  const pluginCtx: PluginContext = ctx ?? {
    hook: <T>(event: string, id: string, handler: (data: T, c: unknown) => Promise<T>, priority?: number) => {
      hook(event, id, handler as never, priority);
    },
    trigger: async <T>(event: string, data: T, c?: unknown) => {
      return trigger(event, data, c);
    },
    logger,
    prisma,
    config: {
      get: async (key: string, defaultValue?: string) => {
        const row = await prisma.systemConfig.findUnique({ where: { key } }).catch(() => null);
        return (row as { value?: string } | null)?.value ?? defaultValue ?? null;
      },
      set: async (key: string, value: string) => {
        await prisma.systemConfig.upsert({
          where: { key },
          update: { value, updatedAt: new Date() },
          create: { key, value, group: key.split('.')[0] || 'general' },
        }).catch((err: Error) => logger.error('[Plugin] config.set 失败:', err));
      },
    },
  };

  const entries = fs.readdirSync(PLUGINS_DIR, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;

    const pluginDir = path.join(PLUGINS_DIR, entry.name);
    const manifestPath = path.join(pluginDir, 'plugin.json');

    if (!fs.existsSync(manifestPath)) continue;

    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

      // 检查是否禁用（跳过原始查询，由调用方控制）
      if (ctx) {
        // 使用 prisma 查询
        const dbPlugin = await pluginCtx.prisma.plugin.findFirst({
          where: { slug: manifest.slug, isActive: true },
        }).catch(() => null);
        if (!dbPlugin) continue;
      }

      const mainPath = path.join(pluginDir, manifest.main || 'index.js');
      if (!fs.existsSync(mainPath)) continue;

      const plugin = await import(mainPath);
      if (plugin.default && typeof plugin.default.install === 'function') {
        await plugin.default.install(pluginCtx);
        pluginCtx.logger.info(`[Plugin] 已加载: ${manifest.name} v${manifest.version}`);
      }
    } catch (err) {
      pluginCtx.logger.error(`[Plugin] 加载失败: ${entry.name}`, err);
    }
  }
}

// ========== 常用钩子事件名 ==========
export const HookEvents = {
  // 文章
  ARTICLE_CREATE: 'article.create',
  ARTICLE_UPDATE: 'article.update',
  ARTICLE_DELETE: 'article.delete',
  ARTICLE_VIEW: 'article.view',
  // 用户
  USER_REGISTER: 'user.register',
  USER_LOGIN: 'user.login',
  USER_UPDATE: 'user.update',
  // 评论
  COMMENT_CREATE: 'comment.create',
  // 询价
  INQUIRY_CREATE: 'inquiry.create',
  INQUIRY_REPLY: 'inquiry.reply',
  // 会员
  MEMBER_POINTS_CHANGE: 'member.points_change',
  MEMBER_LEVEL_UP: 'member.level_up',
  // 表单
  FORM_SUBMIT: 'form.submit',
  // 系统
  SYSTEM_INSTALL: 'system.install',
};
