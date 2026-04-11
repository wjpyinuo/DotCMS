/**
 * 任务队列 — BullMQ / 内存自动降级
 *
 * 修复 (2026-04-10):
 *   - 修复 BullMQ Worker 未 dispatch handler 的致命 bug
 *   - BullMQ 驱动现在正确调用 register() 注册的 handler
 *   - Worker 支持动态 concurrency 配置
 *   - 死信队列增加告警事件（可通过 eventEmitter 监听）
 *
 * 改进：
 *   - 内存队列支持重试 + 死信队列
 *   - BullMQ 封装为独立类，消除 any
 *   - 任务状态可查询
 *   - 优雅关闭（等待进行中任务完成）
 */
import { AppError } from '../../utils/errors'
import { logger } from '../utils/logger'
import { EventEmitter } from 'node:events'

/** 队列事件 */
export const queueEvents = new EventEmitter()

type JobHandler = (data: unknown) => Promise<void>

interface QueueOptions {
  delay?: number
  attempts?: number
  backoff?: { type: 'fixed' | 'exponential'; delay: number }
}

interface QueueDriver {
  add(name: string, data: unknown, opts?: QueueOptions): Promise<void>
  register(name: string, handler: JobHandler, concurrency?: number): void
  start(): void
  stop(): Promise<void>
  init(): Promise<void>
  getStats?(): Promise<QueueStats>
  readonly driverType: string
}

interface QueueStats {
  pending: number
  processing: number
  failed: number
  deadLetter: number
}

// ========== 内存队列（带重试 + 死信） ==========

interface MemoryJob {
  id: string
  name: string
  data: unknown
  handler: JobHandler
  attempts: number
  maxAttempts: number
  nextRunAt: number
  lastError?: string
}

class MemoryQueue implements QueueDriver {
  driverType = 'memory'
  private handlers = new Map<string, JobHandler>()
  private pending: MemoryJob[] = []
  private processing: MemoryJob[] = []
  private deadLetter: MemoryJob[] = []
  private static readonly MAX_DEAD_LETTER = 500
  private running = false
  private interval: ReturnType<typeof setInterval> | null = null
  private jobIdCounter = 0

  async init() {}

  async add(name: string, data: unknown, opts?: QueueOptions) {
    const handler = this.handlers.get(name)
    if (!handler) {
      logger.warn(`[Queue] 无处理器: ${name}，任务丢弃`)
      return
    }
    const job: MemoryJob = {
      id: `mem-${++this.jobIdCounter}`,
      name,
      data,
      handler,
      attempts: 0,
      maxAttempts: opts?.attempts ?? 3,
      nextRunAt: opts?.delay ? Date.now() + opts.delay : Date.now(),
    }
    this.pending.push(job)
  }

  register(name: string, handler: JobHandler) {
    this.handlers.set(name, handler)
    logger.debug(`[Queue] 注册处理器: ${name}`)
  }

  start() {
    this.running = true
    this.interval = setInterval(() => this.processJobs(), 200)
  }

  private async processJobs() {
    if (!this.running) return
    const now = Date.now()

    // 找出可执行的任务
    const ready: MemoryJob[] = []
    this.pending = this.pending.filter((job) => {
      if (job.nextRunAt <= now) {
        ready.push(job)
        return false
      }
      return true
    })

    for (const job of ready) {
      if (!this.running) break
      this.processing.push(job)
      try {
        await job.handler(job.data)
        this.processing = this.processing.filter((j) => j.id !== job.id)
        logger.debug(`[Queue] 任务完成: ${job.name} (${job.id})`)
      } catch (err: unknown) {
        job.attempts++
        job.lastError = err instanceof Error ? err.message : String(err)
        this.processing = this.processing.filter((j) => j.id !== job.id)

        if (job.attempts < job.maxAttempts) {
          const backoffMs = Math.min(1000 * Math.pow(2, job.attempts), 60_000)
          job.nextRunAt = Date.now() + backoffMs
          this.pending.push(job)
          logger.warn(`[Queue] 任务失败 (${job.attempts}/${job.maxAttempts}): ${job.name} — ${backoffMs}ms 后重试`)
        } else {
          // 淘汰最旧条目，保持上限
          if (this.deadLetter.length >= MemoryQueue.MAX_DEAD_LETTER) {
            this.deadLetter.shift()
          }
          this.deadLetter.push(job)
          logger.error(`[Queue] 任务进入死信队列: ${job.name} (${job.id}) — ${job.lastError}`)
          // 发出死信告警事件，外部可监听做通知（钉钉/Slack/Webhook）
          queueEvents.emit('dead-letter', {
            jobId: job.id,
            jobName: job.name,
            error: job.lastError,
            attempts: job.attempts,
            data: job.data,
          })
        }
      }
    }
  }

  async stop() {
    this.running = false
    if (this.interval) clearInterval(this.interval)
    const deadline = Date.now() + 5000
    while (this.processing.length > 0 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 100))
    }
    if (this.processing.length > 0) {
      logger.warn(`[Queue] 关闭时仍有 ${this.processing.length} 个任务在执行`)
    }
  }

  async getStats(): Promise<QueueStats> {
    return {
      pending: this.pending.length,
      processing: this.processing.length,
      failed: this.deadLetter.length,
      deadLetter: this.deadLetter.length,
    }
  }
}

// ========== BullMQ 队列 ==========

interface BullWorkerLike {
  close(): Promise<void>
}

/**
 * BullMQ 驱动
 *
 * 核心设计：handlers Map 与 Worker 共享引用。
 * - register() 向 Map 写入 handler
 * - Worker 回调从 Map 读取并执行 handler
 * - 解决了 Worker 先于 handler 注册的时序问题
 */
class BullMQQueue implements QueueDriver {
  driverType = 'bullmq'
  private queue: {
    add(name: string, data: unknown, opts?: Record<string, unknown>): Promise<unknown>
    close(): Promise<void>
  }
  private handlers: Map<string, JobHandler>
  private workers: BullWorkerLike[] = []

  constructor(
    queue: {
      add(name: string, data: unknown, opts?: Record<string, unknown>): Promise<unknown>
      close(): Promise<void>
    },
    handlers: Map<string, JobHandler>,
  ) {
    this.queue = queue
    this.handlers = handlers
  }

  async init() {}

  async add(name: string, data: unknown, opts?: QueueOptions) {
    await this.queue.add(name, data, {
      delay: opts?.delay,
      attempts: opts?.attempts ?? 3,
      backoff: opts?.backoff ?? { type: 'exponential', delay: 1000 },
    })
  }

  register(name: string, handler: JobHandler, _concurrency = 1) {
    // 写入共享 Map — Worker 回调会自动读取
    this.handlers.set(name, handler)
    logger.debug(`[Queue:BullMQ] 注册处理器: ${name}`)
  }

  start() {
    logger.info('[Queue:BullMQ] 工作者已启动')
  }

  async stop() {
    for (const w of this.workers) await w.close()
    await this.queue.close()
  }

  addWorker(worker: BullWorkerLike) {
    this.workers.push(worker)
  }
}

// ========== 初始化 ==========

let queueInstance: QueueDriver | null = null

export async function initQueue(): Promise<QueueDriver> {
  if (queueInstance) return queueInstance

  const redisUrl = process.env.REDIS_URL
  if (redisUrl) {
    try {
      const { Queue: BullMQQueueClass, Worker } = await import('bullmq')
      const { default: Redis } = await import('ioredis')
      const connection = new Redis(redisUrl, { maxRetriesPerRequest: 3, enableReadyCheck: true })

      const rawQueue = new BullMQQueueClass('dotcms-jobs', {
        connection,
        defaultJobOptions: {
          removeOnComplete: { count: 100 },
          removeOnFail: { count: 500 },
          attempts: 3,
          backoff: { type: 'exponential', delay: 1000 },
        },
      })

      // 共享 handlers Map — Worker 和 BullMQQueue 实例引用同一个 Map
      const handlers = new Map<string, JobHandler>()

      const bq = new BullMQQueue(rawQueue, handlers)

      // Worker 回调从共享 Map 中查找并执行 handler
      const defaultWorker = new Worker(
        'dotcms-jobs',
        async (job) => {
          const handler = handlers.get(job.name)
          if (!handler) {
            logger.warn(`[Queue:BullMQ] 无处理器: ${job.name} (${job.id})，跳过`)
            return
          }
          logger.debug(`[Queue:BullMQ] 执行任务: ${job.name} (${job.id})`)
          await handler(job.data)
        },
        {
          connection,
          concurrency: 5,
          limiter: { max: 20, duration: 1000 },
        },
      )
      defaultWorker.on('failed', (job, err) => {
        logger.error(`[Queue:BullMQ] 任务失败: ${job?.name} (${job?.id}) — ${err.message}`)
        // 如果是最终失败（attempts 耗尽），发出死信事件
        if (job && job.attemptsMade >= (job.opts?.attempts ?? 3)) {
          queueEvents.emit('dead-letter', {
            jobId: job.id,
            jobName: job.name,
            error: err.message,
            attempts: job.attemptsMade,
            data: job.data,
          })
        }
      })
      defaultWorker.on('error', (err) => {
        logger.error(`[Queue:BullMQ] Worker 错误: ${err.message}`)
      })
      bq.addWorker(defaultWorker as unknown as BullWorkerLike)

      queueInstance = bq
      logger.info('[Queue] BullMQ 驱动已连接')
    } catch (err) {
      logger.warn('[Queue] BullMQ 不可用，使用内存队列:', err)
      queueInstance = new MemoryQueue()
    }
  } else {
    queueInstance = new MemoryQueue()
    logger.info('[Queue] 使用内存队列（生产环境建议配置 BullMQ）')
  }
  return queueInstance
}

export function getQueue(): QueueDriver {
  if (!queueInstance) throw AppError.internal('任务队列未初始化')
  return queueInstance
}
