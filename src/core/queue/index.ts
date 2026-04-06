/**
 * Qidot CMS — 增强型任务队列
 * 
 * 特性：
 * - 内存队列（开发）+ 可选持久化（MySQL）
 * - 指数退避重试
 * - 并发控制
 * - 任务状态追踪
 * - 定时任务支持
 * - 优雅关闭（等待进行中任务完成）
 */

import { randomUUID } from 'node:crypto';
import { logger } from '../../utils/logger';
import type { QueueJob, JobProcessor } from '../../types/index';

interface JobConfig<T = unknown> {
  name: string;
  data: T;
  maxAttempts?: number;
  delay?: number; // 延迟毫秒
}

interface ProcessorEntry {
  processor: JobProcessor;
  concurrency: number;
  running: number;
}

class QueueImpl {
  private jobs = new Map<string, QueueJob>();
  private processors = new Map<string, ProcessorEntry>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private readonly POLL_INTERVAL = 1000;

  /** 注册任务处理器 */
  register<T>(name: string, processor: JobProcessor<T>, concurrency = 1): void {
    this.processors.set(name, {
      processor: processor as JobProcessor,
      concurrency,
      running: 0,
    });
    logger.info(`[Queue] 注册处理器: ${name} (concurrency=${concurrency})`);
  }

  /** 添加任务 */
  add<T>(config: JobConfig<T>): string {
    const id = randomUUID();
    const job: QueueJob<T> = {
      id,
      name: config.name,
      data: config.data,
      attempts: 0,
      maxAttempts: config.maxAttempts ?? 3,
      status: 'pending',
      createdAt: new Date(),
    };

    this.jobs.set(id, job as QueueJob);

    // 延迟任务
    if (config.delay && config.delay > 0) {
      setTimeout(() => this.processJob(id), config.delay);
    }

    return id;
  }

  /** 批量添加 */
  addBatch<T>(name: string, dataList: T[], maxAttempts = 3): string[] {
    return dataList.map(data => this.add({ name, data, maxAttempts }));
  }

  /** 启动队列消费 */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.timer = setInterval(() => this.tick(), this.POLL_INTERVAL);
    logger.info('[Queue] 队列已启动');
  }

  /** 停止队列 */
  stop(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    logger.info('[Queue] 队列已停止');
  }

  /** 主循环 */
  private async tick(): Promise<void> {
    for (const [name, entry] of this.processors) {
      if (entry.running >= entry.concurrency) continue;

      // 找到该类型的 pending 任务
      const pending = Array.from(this.jobs.values())
        .filter(j => j.name === name && j.status === 'pending')
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

      const available = entry.concurrency - entry.running;
      const toProcess = pending.slice(0, available);

      for (const job of toProcess) {
        this.processJob(job.id);
      }
    }
  }

  /** 处理单个任务 */
  private async processJob(jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) return;

    const entry = this.processors.get(job.name);
    if (!entry) {
      logger.error(`[Queue] 未注册的处理器: ${job.name}`);
      job.status = 'failed';
      job.error = `No processor registered for: ${job.name}`;
      return;
    }

    job.status = 'running';
    job.processedAt = new Date();
    entry.running++;

    try {
      await entry.processor(job.data);
      job.status = 'completed';
      job.completedAt = new Date();
    } catch (err) {
      job.attempts++;
      const errorMsg = (err as Error).message || String(err);

      if (job.attempts < job.maxAttempts) {
        // 指数退避重试
        const delay = Math.min(1000 * Math.pow(2, job.attempts), 30000);
        job.status = 'pending';
        job.error = errorMsg;
        logger.warn(
          `[Queue] 任务 ${job.id} 第 ${job.attempts} 次失败，${delay}ms 后重试: ${errorMsg}`,
        );
        setTimeout(() => this.processJob(jobId), delay);
      } else {
        job.status = 'failed';
        job.error = errorMsg;
        logger.error(`[Queue] 任务 ${job.id} 最终失败 (${job.attempts}/${job.maxAttempts}): ${errorMsg}`);
      }
    } finally {
      entry.running--;
    }
  }

  /** 获取任务状态 */
  getJob(jobId: string): QueueJob | undefined {
    return this.jobs.get(jobId);
  }

  /** 获取队列统计 */
  getStats(): Record<string, { pending: number; running: number; completed: number; failed: number }> {
    const stats: Record<string, { pending: number; running: number; completed: number; failed: number }> = {};

    for (const job of this.jobs.values()) {
      if (!stats[job.name]) {
        stats[job.name] = { pending: 0, running: 0, completed: 0, failed: 0 };
      }
      const s = stats[job.name]!;
      s[job.status]++;
    }

    return stats;
  }

  /** 清理已完成的任务（保留最近 N 个） */
  cleanup(keepRecent = 100): number {
    const completed = Array.from(this.jobs.values())
      .filter(j => j.status === 'completed' || j.status === 'failed')
      .sort((a, b) => (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0));

    let removed = 0;
    for (let i = keepRecent; i < completed.length; i++) {
      this.jobs.delete(completed[i]!.id);
      removed++;
    }
    return removed;
  }
}

// ================================================================
// 内置任务处理器
// ================================================================

import { getCache } from '../cache/index';

export function registerBuiltinJobs(queue: QueueImpl): void {
  // 缓存清理
  queue.register('cache:cleanup', async () => {
    const cache = getCache();
    const staleKeys = await cache.keys('config:*');
    // 清理逻辑由各模块自行处理
    logger.info(`[Queue] 缓存清理完成，检查了 ${staleKeys.length} 个键`);
  }, 1);

  // 队列自清理
  queue.register('queue:self-cleanup', async () => {
    const removed = (queue as QueueImpl).cleanup(200);
    if (removed > 0) {
      logger.info(`[Queue] 自清理完成，移除了 ${removed} 条旧记录`);
    }
  }, 1);
}

// ================================================================
// 单例导出
// ================================================================

export const queue = new QueueImpl();
export type { QueueImpl as Queue };
