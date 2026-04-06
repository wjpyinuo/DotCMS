/**
 * 异步任务队列（数据库驱动）
 *
 * 用于：邮件发送、短信发送、图片处理、数据导出等耗时操作
 *
 * 用法：
 *   import { queue } from '../core/queue/index.js';
 *
 *   // 入队
 *   await queue.dispatch('email:send', { to: 'user@example.com', subject: 'Hello' });
 *
 *   // 注册处理器
 *   queue.register('email:send', async (data) => { ... });
 *
 *   // 启动消费者
 *   queue.start();
 */
import prisma from '../../database/prisma/client.js';
import { logger } from '../../utils/logger.js';
import { eventBus } from '../events.js';

// ---- 内存队列（开发 / 小规模部署） ----
class MemoryQueue {
  constructor() {
    this.jobs = [];
    this.processing = false;
    this.handlers = new Map();
    this.concurrency = Number(process.env.QUEUE_CONCURRENCY) || 3;
    this.activeJobs = 0;
    this.stats = { processed: 0, failed: 0, pending: 0 };
    this.pollInterval = null;
  }

  /**
   * 注册任务处理器
   */
  register(jobType, handler) {
    this.handlers.set(jobType, handler);
    logger.debug(`队列处理器已注册: ${jobType}`);
  }

  /**
   * 入队
   */
  async dispatch(jobType, data = {}, options = {}) {
    const job = {
      id: `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      type: jobType,
      data: JSON.stringify(data),
      priority: options.priority || 0,
      attempts: 0,
      maxAttempts: options.maxAttempts || 3,
      delay: options.delay || 0, // 延迟秒数
      status: 'pending',
      createdAt: new Date(),
      processAt: options.delay
        ? new Date(Date.now() + options.delay * 1000)
        : new Date(),
    };

    this.jobs.push(job);
    this.jobs.sort((a, b) => b.priority - a.priority); // 高优先级先执行
    this.stats.pending++;

    logger.debug(`任务入队: ${jobType} [${job.id}]`);

    // 如果消费者在运行，立即尝试处理
    if (this.pollInterval) {
      this._processNext();
    }

    return job;
  }

  /**
   * 启动消费者
   */
  start() {
    if (this.pollInterval) return;

    logger.info('队列消费者已启动');
    this.pollInterval = setInterval(() => this._processNext(), 1000);
    this._processNext();
  }

  /**
   * 停止消费者
   */
  stop() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    logger.info('队列消费者已停止');
  }

  /**
   * 处理下一个任务
   */
  async _processNext() {
    if (this.activeJobs >= this.concurrency) return;

    const now = new Date();
    const job = this.jobs.find(
      j => j.status === 'pending' && j.processAt <= now
    );
    if (!job) return;

    job.status = 'processing';
    this.activeJobs++;
    this.stats.pending--;

    const handler = this.handlers.get(job.type);
    if (!handler) {
      logger.warn(`未找到处理器: ${job.type}`);
      job.status = 'failed';
      job.error = '未注册的处理器';
      this.activeJobs--;
      this.stats.failed++;
      return;
    }

    try {
      const data = JSON.parse(job.data);
      await handler(data);
      job.status = 'completed';
      job.completedAt = new Date();
      this.stats.processed++;

      // 从队列移除
      const idx = this.jobs.indexOf(job);
      if (idx > -1) this.jobs.splice(idx, 1);

      logger.debug(`任务完成: ${job.type} [${job.id}]`);
    } catch (err) {
      job.attempts++;
      job.error = err.message;

      if (job.attempts < job.maxAttempts) {
        // 重试：指数退避
        job.status = 'pending';
        job.processAt = new Date(Date.now() + Math.pow(2, job.attempts) * 5000);
        logger.warn(`任务重试 (${job.attempts}/${job.maxAttempts}): ${job.type} [${job.id}]`);
      } else {
        job.status = 'failed';
        this.stats.failed++;
        logger.error(`任务失败: ${job.type} [${job.id}] - ${err.message}`);
        eventBus.emit('queue.job_failed', { job, error: err.message });
      }
    } finally {
      this.activeJobs--;
    }
  }

  /**
   * 获取队列状态
   */
  getStats() {
    return {
      ...this.stats,
      pending: this.jobs.filter(j => j.status === 'pending').length,
      processing: this.jobs.filter(j => j.status === 'processing').length,
      handlers: [...this.handlers.keys()],
    };
  }

  /**
   * 清空队列
   */
  async clear() {
    this.jobs = [];
    this.stats.pending = 0;
  }
}

// ---- 单例 ----
export const queue = new MemoryQueue();

// ---- 内置任务处理器 ----
export function registerBuiltinJobs() {
  // 邮件发送
  queue.register('email:send', async (data) => {
    const { sendEmail } = await import('../../services/email.service.js');
    await sendEmail(data.to, data.subject, data.html, data.options);
  });

  // 短信发送
  queue.register('sms:send', async (data) => {
    const { sendSMS } = await import('../../services/sms.service.js');
    await sendSMS(data.phone, data.templateKey, data.params);
  });

  // 缓存预热
  queue.register('cache:warm', async (data) => {
    const { cache } = await import('../cache/index.js');
    logger.info('缓存预热任务执行');
  });

  logger.info('内置队列处理器已注册');
}
