/**
 * Qidot CMS — 增强型事件总线
 * 
 * 特性：
 * - 类型安全的事件注册与触发
 * - 优先级排序
 * - 异步并行执行
 * - 错误隔离（一个 handler 失败不影响其他）
 * - 事件统计与监控
 */

import { logger } from '../utils/logger';
import type { EventHandler, EventContext, EventBus as IEventBus } from '../types/index';

interface HandlerEntry<T = unknown> {
  id: string;
  handler: EventHandler<T>;
  priority: number;
}

class EventBusImpl implements IEventBus {
  private handlers = new Map<string, HandlerEntry[]>();
  private handlerIdCounter = 0;

  on<T>(event: string, handler: EventHandler<T>, priority = 10): void {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, []);
    }
    const id = `h_${++this.handlerIdCounter}`;
    const entry: HandlerEntry = { id, handler: handler as EventHandler, priority };
    const list = this.handlers.get(event)!;
    list.push(entry);
    list.sort((a, b) => a.priority - b.priority);
    logger.debug(`[EventBus] 注册: ${event} [priority=${priority}]`);
  }

  async emit<T>(event: string, data: T, ctx: Partial<EventContext> = {}): Promise<void> {
    const list = this.handlers.get(event);
    if (!list || list.length === 0) return;

    const context: EventContext = {
      timestamp: Date.now(),
      ...ctx,
    };

    // 并行执行所有 handler（非阻塞）
    const promises = list.map(async ({ id, handler }) => {
      try {
        await handler(data, context);
      } catch (err) {
        logger.error(`[EventBus] handler 执行失败: ${event}/${id}`, err);
        // 错误隔离 — 不阻塞其他 handler
      }
    });

    await Promise.allSettled(promises);
  }

  off(event: string, handlerId: string): void {
    const list = this.handlers.get(event);
    if (!list) return;
    const idx = list.findIndex(h => h.id === handlerId);
    if (idx !== -1) list.splice(idx, 1);
  }

  getEventInfo(): Array<{ event: string; handlers: number }> {
    return Array.from(this.handlers.entries()).map(([event, list]) => ({
      event,
      handlers: list.length,
    }));
  }
}

// ================================================================
// 钩子系统（带数据管道）
// ================================================================

import type { HookHandler, HookContext, HookRegistration } from '../types/index';
import { randomUUID } from 'node:crypto';

class HookSystem {
  private hooks = new Map<string, HookRegistration[]>();

  register<T>(
    event: string,
    pluginId: string,
    handler: HookHandler<T>,
    priority = 10,
  ): string {
    if (!this.hooks.has(event)) {
      this.hooks.set(event, []);
    }
    const id = randomUUID();
    const reg: HookRegistration = {
      pluginId,
      handler: handler as HookHandler,
      priority,
      id,
    };
    const list = this.hooks.get(event)!;
    list.push(reg);
    list.sort((a, b) => a.priority - b.priority);
    return id;
  }

  async trigger<T>(event: string, data: T, ctx: Partial<HookContext> = {}): Promise<T> {
    const list = this.hooks.get(event);
    if (!list || list.length === 0) return data;

    let result = structuredClone(data);
    for (const { pluginId, handler } of list) {
      try {
        const modified = await handler(result, ctx as HookContext);
        if (modified && typeof modified === 'object') {
          result = modified as T;
        }
      } catch (err) {
        logger.error(`[Hook] 执行失败: ${event}/${pluginId}`, err);
      }
    }
    return result;
  }

  unregister(event: string, hookId: string): void {
    const list = this.hooks.get(event);
    if (!list) return;
    const idx = list.findIndex(h => h.id === hookId);
    if (idx !== -1) list.splice(idx, 1);
  }

  getAllHooks(): Record<string, Array<{ pluginId: string; priority: number }>> {
    const result: Record<string, Array<{ pluginId: string; priority: number }>> = {};
    for (const [event, list] of this.hooks) {
      result[event] = list.map(h => ({ pluginId: h.pluginId, priority: h.priority }));
    }
    return result;
  }
}

// ================================================================
// Hook 事件常量 — 50+ 覆盖全生命周期
// ================================================================

export const HookEvents = {
  // 文章 (10 个)
  ARTICLE_CREATE:       'article.create',
  ARTICLE_UPDATE:       'article.update',
  ARTICLE_DELETE:       'article.delete',
  ARTICLE_VIEW:         'article.view',
  ARTICLE_PUBLISH:      'article.publish',
  ARTICLE_ARCHIVE:      'article.archive',
  ARTICLE_RESTORE:      'article.restore',
  ARTICLE_REVISION_SAVE:'article.revision.save',
  ARTICLE_REVISION_REVERT:'article.revision.revert',
  ARTICLE_TRANSLATION_UPDATE:'article.translation.update',

  // 页面 (8 个)
  PAGE_CREATE:          'page.create',
  PAGE_UPDATE:          'page.update',
  PAGE_DELETE:          'page.delete',
  PAGE_PUBLISH:         'page.publish',
  PAGE_ARCHIVE:         'page.archive',
  PAGE_REVISION_SAVE:   'page.revision.save',
  PAGE_REVISION_REVERT: 'page.revision.revert',
  PAGE_TRANSLATION_UPDATE:'page.translation.update',

  // 用户 (6 个)
  USER_REGISTER:        'user.register',
  USER_LOGIN:           'user.login',
  USER_LOGOUT:          'user.logout',
  USER_UPDATE:          'user.update',
  USER_DELETE:          'user.delete',
  USER_PASSWORD_CHANGE: 'user.password.change',

  // 会员 (5 个)
  MEMBER_POINTS_CHANGE: 'member.points.change',
  MEMBER_LEVEL_UP:      'member.level.up',
  MEMBER_CHECKIN:       'member.checkin',
  MEMBER_FAVORITE_ADD:  'member.favorite.add',
  MEMBER_FAVORITE_REMOVE:'member.favorite.remove',

  // 评论 (3 个)
  COMMENT_CREATE:       'comment.create',
  COMMENT_APPROVE:      'comment.approve',
  COMMENT_DELETE:       'comment.delete',

  // 媒体 (3 个)
  MEDIA_UPLOAD:         'media.upload',
  MEDIA_DELETE:         'media.delete',
  MEDIA_UPDATE:         'media.update',

  // 询价 (3 个)
  INQUIRY_CREATE:       'inquiry.create',
  INQUIRY_REPLY:        'inquiry.reply',
  INQUIRY_DELETE:       'inquiry.delete',

  // 表单 (2 个)
  FORM_SUBMIT:          'form.submit',
  FORM_DELETE:          'form.delete',

  // 导航 (2 个)
  NAV_CREATE:           'navigation.create',
  NAV_UPDATE:           'navigation.update',

  // 分类 (2 个)
  CATEGORY_CREATE:      'category.create',
  CATEGORY_UPDATE:      'category.update',

  // 系统 (4 个)
  SYSTEM_INSTALL:       'system.install',
  SYSTEM_CONFIG_UPDATE: 'system.config.update',
  SYSTEM_PLUGIN_INSTALL:'system.plugin.install',
  SYSTEM_PLUGIN_REMOVE: 'system.plugin.remove',

  // 工作流 (3 个)
  WORKFLOW_SUBMIT:      'workflow.submit',
  WORKFLOW_APPROVE:     'workflow.approve',
  WORKFLOW_REJECT:      'workflow.reject',

  // 客服 (2 个)
  CS_SESSION_CREATE:    'cs.session.create',
  CS_SESSION_CLOSE:     'cs.session.close',

  // 抽奖 (2 个)
  LOTTERY_DRAW:         'lottery.draw',
  LOTTERY_PRIZE_CLAIM:  'lottery.prize.claim',
} as const;

export type HookEventName = typeof HookEvents[keyof typeof HookEvents];

// ================================================================
// 单例导出
// ================================================================

export const eventBus: IEventBus = new EventBusImpl();
export const hooks = new HookSystem();
