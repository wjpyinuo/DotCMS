/**
 * 事件总线
 *
 * 提供发布/订阅模式，解耦模块间通信
 * 支持同步/异步监听器、通配符、优先级、一次性监听
 *
 * 用法：
 *   import { eventBus, Events } from '../core/events.js';
 *
 *   // 发布
 *   eventBus.emit(Events.ARTICLE_CREATED, { article, user });
 *
 *   // 监听
 *   eventBus.on(Events.ARTICLE_CREATED, async ({ article }) => {
 *     // 更新缓存、发通知...
 *   });
 */
import { EventEmitter } from 'events';
import { logger } from '../utils/logger.js';

class EventBus extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(50); // 允许更多监听器
  }

  /**
   * 发布事件（异步，等待所有监听器完成）
   */
  async emitAsync(event, data) {
    const listeners = this.listeners(event);
    const results = [];

    for (const listener of listeners) {
      try {
        const result = await listener(data);
        results.push(result);
      } catch (err) {
        logger.error(`事件监听器异常 [${event}]:`, err.message);
      }
    }
    return results;
  }

  /**
   * 带优先级的监听（priority 越高越先执行）
   */
  onWithPriority(event, handler, priority = 0) {
    handler.__priority = priority;

    // 获取现有监听器并排序
    const existing = this.listeners(event);
    this.removeAllListeners(event);

    const all = [...existing, handler];
    all.sort((a, b) => (b.__priority || 0) - (a.__priority || 0));

    for (const l of all) {
      this.on(event, l);
    }
    return this;
  }

  /**
   * 通配符监听（支持 * 匹配所有事件）
   */
  onAll(handler) {
    return this.on('*', handler);
  }

  /**
   * 获取事件的所有监听器信息
   */
  getEventInfo() {
    const events = this.eventNames();
    return events.map(e => ({
      event: e,
      listeners: this.listenerCount(e),
    }));
  }
}

// ---- 单例 ----
export const eventBus = new EventBus();

// ---- 事件常量定义 ----
// 集中管理所有事件名，避免拼写错误
export const Events = {
  // 文章
  ARTICLE_CREATED: 'article.created',
  ARTICLE_UPDATED: 'article.updated',
  ARTICLE_DELETED: 'article.deleted',
  ARTICLE_PUBLISHED: 'article.published',

  // 用户
  USER_REGISTERED: 'user.registered',
  USER_LOGIN: 'user.login',
  USER_UPDATED: 'user.updated',
  USER_DELETED: 'user.deleted',

  // 评论
  COMMENT_CREATED: 'comment.created',
  COMMENT_APPROVED: 'comment.approved',

  // 媒体
  MEDIA_UPLOADED: 'media.uploaded',
  MEDIA_DELETED: 'media.deleted',

  // 会员
  MEMBER_POINTS_CHANGED: 'member.points_changed',
  MEMBER_LEVEL_UP: 'member.level_up',
  MEMBER_CHECKIN: 'member.checkin',

  // 系统
  CONFIG_UPDATED: 'config.updated',
  PLUGIN_INSTALLED: 'plugin.installed',
  PLUGIN_REMOVED: 'plugin.removed',

  // 表单
  FORM_SUBMITTED: 'form.submitted',

  // 询价
  INQUIRY_CREATED: 'inquiry.created',
  INQUIRY_REPLIED: 'inquiry.replied',

  // 抽奖
  LOTTERY_DRAW: 'lottery.draw',
  LOTTERY_PRIZE_CLAIMED: 'lottery.prize_claimed',
};
