/**
 * 插件系统核心 — 生命周期钩子 + Webhook（严格类型版）
 *
 * 提供：
 * 1. 钩子注册/触发（带优先级排序）
 * 2. Webhook 触发（类型安全查询）
 * 3. 插件加载器（manifest 驱动）
 */
import prisma from '../../database/prisma/client.js';
import { logger } from '../../utils/logger.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  HookHandler,
  HookContext,
  PluginManifest,
  PluginContext as PluginCtxInterface,
} from '../../types/index.js';

const __dirname: string = path.dirname(fileURLToPath(import.meta.url));

// ================================================================
// 类型定义
// ================================================================

interface HookEntry {
  pluginId: string;
  handler: HookHandler<unknown>;
  priority: number;
}

interface HookInfo {
  pluginId: string;
  priority: number;
}

// ================================================================
// 生命周期钩子
// ================================================================

const hooks: Record<string, HookEntry[]> = {};

/**
 * 注册钩子
 * @param event - 事件名（如 'article.create'）
 * @param pluginId - 插件标识
 * @param handler - 处理函数
 * @param priority - 优先级（越小越先执行，默认 10）
 */
export function hook<T>(
  event: string,
  pluginId: string,
  handler: HookHandler<T>,
  priority: number = 10,
): void {
  if (!hooks[event]) hooks[event] = [];
  hooks[event].push({ pluginId, handler: handler as HookHandler<unknown>, priority });
  hooks[event].sort((a, b) => a.priority - b.priority);
  logger.info(`[Plugin] 钩子注册: ${event} <- ${pluginId}`);
}

/**
 * 触发钩子链
 * @param event - 事件名
 * @param data - 事件数据（会被链式修改）
 * @param context - 上下文（req, user, prisma 等）
 * @returns 经过所有钩子处理后的数据
 */
export async function trigger<T extends Record<string, unknown>>(
  event: string,
  data: T,
  context: Partial<HookContext> = {},
): Promise<T> {
  const handlers = hooks[event];
  if (!handlers || handlers.length === 0) return data;

  let result: T = { ...data };
  for (const { pluginId, handler } of handlers) {
    try {
      const modified = await handler(result, { ...context, prisma } as HookContext);
      if (modified && typeof modified === 'object') {
        result = { ...result, ...(modified as Partial<T>) };
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error(`[Plugin] 钩子执行失败: ${event}/${pluginId} - ${msg}`);
    }
  }
  return result;
}

/**
 * 获取所有已注册钩子概览
 */
export function getHooks(): Record<string, HookInfo[]> {
  const result: Record<string, HookInfo[]> = {};
  for (const [event, entries] of Object.entries(hooks)) {
    result[event] = entries.map(({ pluginId, priority }) => ({ pluginId, priority }));
  }
  return result;
}

// ================================================================
// Webhook 系统（类型安全查询）
// ================================================================

/**
 * 触发 Webhook — 将事件推送至外部 URL
 * 使用 Prisma 类型安全查询替代 $queryRaw
 */
export async function triggerWebhook(event: string, payload: unknown): Promise<void> {
  try {
    // 类型安全查询：Prisma 的 findMany + contains 替代 raw SQL
    const webhooks = await prisma.webhook.findMany({
      where: {
        isActive: true,
        events: { contains: event },
      },
    });

    if (webhooks.length === 0) return;

    const body: string = JSON.stringify({
      event,
      timestamp: new Date().toISOString(),
      data: payload,
    });

    for (const wh of webhooks) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10_000);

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
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        logger.error(`[Webhook] 失败: ${event} -> ${wh.url} - ${msg}`);
      }
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error('[Webhook] 查询失败:', msg);
  }
}

// ================================================================
// 插件加载器
// ================================================================

const PLUGINS_DIR: string = path.resolve(__dirname, '..', '..', 'plugins');

// 重新导出 PluginContext 接口（供 app.ts 等消费）
export type PluginContext = PluginCtxInterface;

interface PluginModule {
  default?: {
    install: (ctx: PluginContext) => Promise<void>;
  };
}

interface PluginManifestFile extends PluginManifest {
  main: string;
  name: string;
  slug: string;
  version: string;
}

/**
 * 加载所有已安装插件（上下文感知版）
 * @param ctx - 由 app.ts 传入的依赖上下文；未传入则使用模块内部 hook/trigger
 */
export async function loadPlugins(ctx?: PluginContext): Promise<void> {
  if (!fs.existsSync(PLUGINS_DIR)) {
    fs.mkdirSync(PLUGINS_DIR, { recursive: true });
    return;
  }

  const pluginCtx: PluginContext = ctx ?? {
    hook: <T>(event: string, id: string, handler: HookHandler<T>, priority?: number) => {
      hook(event, id, handler, priority);
    },
    trigger: async <T>(_event: string, data: T, _c?: Partial<HookContext>): Promise<T> => {
      // fallback trigger — 实际不会被调用（ctx 未传入时插件加载不会查询 DB）
      return data;
    },
    logger: logger as unknown as PluginContext['logger'],
    prisma,
    config: {
      get: async (key: string, defaultValue?: string): Promise<string | null> => {
        const row = await prisma.systemConfig.findUnique({ where: { key } }).catch(() => null);
        return row?.value ?? defaultValue ?? null;
      },
      set: async (key: string, value: string): Promise<void> => {
        await prisma.systemConfig.upsert({
          where: { key },
          update: { value, updatedAt: new Date() },
          create: { key, value, group: key.split('.')[0] || 'general' },
        });
      },
    },
  };

  const entries = fs.readdirSync(PLUGINS_DIR, { withFileTypes: true });

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;

    const pluginDir: string = path.join(PLUGINS_DIR, entry.name);
    const manifestPath: string = path.join(pluginDir, 'plugin.json');

    if (!fs.existsSync(manifestPath)) continue;

    try {
      const manifest: PluginManifestFile = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

      // 检查数据库中是否启用
      if (ctx) {
        const dbPlugin = await pluginCtx.prisma.plugin.findFirst({
          where: { slug: manifest.slug, isActive: true },
        }).catch(() => null);
        if (!dbPlugin) continue;
      }

      const mainPath: string = path.join(pluginDir, manifest.main || 'index.js');
      if (!fs.existsSync(mainPath)) continue;

      const plugin: PluginModule = await import(mainPath);
      if (plugin.default && typeof plugin.default.install === 'function') {
        await plugin.default.install(pluginCtx);
        pluginCtx.logger.info(`[Plugin] 已加载: ${manifest.name} v${manifest.version}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      pluginCtx.logger.error(`[Plugin] 加载失败: ${entry.name} - ${msg}`);
    }
  }
}

// ================================================================
// 常用钩子事件名（const enum 替代对象）
// ================================================================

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
} as const;

export type HookEventName = typeof HookEvents[keyof typeof HookEvents];
