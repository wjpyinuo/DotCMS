/**
 * 任务队列 — BullMQ / 内存自动降级
 *
 * 改进：
 *   - 内存队列支持重试 + 死信队列
 *   - BullMQ 配置完善（removeOnComplete/removeOnFail）
 *   - 任务状态可查询
 *   - 优雅关闭（等待进行中任务完成）
 */
import { logger } from '../utils/logger'

type JobHandler = (data: any) => Promise<void>

interface QueueOptions {
  delay?: number
  attempts?: number
  backoff?: { type: 'fixed' | 'exponential'; delay: number }
}

interface QueueDriver {
  add(name: string, data: any, opts?: QueueOptions): Promise<void>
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
  data: any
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
  private running = false
  private interval: ReturnType<typeof setInterval> | null = null
  private jobIdCounter = 0

  async init() {}

  async add(name: string, data: any, opts?: QueueOptions) {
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
    this.pending = this.pending.filter(job => {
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
        // 成功：从 processing 移除
        this.processing = this.processing.filter(j => j.id !== job.id)
        logger.debug(`[Queue] 任务完成: ${job.name} (${job.id})`)
      } catch (err: any) {
        job.attempts++
        job.lastError = err?.message || String(err)
        this.processing = this.processing.filter(j => j.id !== job.id)

        if (job.attempts < job.maxAttempts) {
          // 指数退避重试
          const backoffMs = Math.min(1000 * Math.pow(2, job.attempts), 60_000)
          job.nextRunAt = Date.now() + backoffMs
          this.pending.push(job)
          logger.warn(`[Queue] 任务失败 (${job.attempts}/${job.maxAttempts}): ${job.name} — ${backoffMs}ms 后重试`)
        } else {
          // 进入死信队列
          this.deadLetter.push(job)
          logger.error(`[Queue] 任务进入死信队列: ${job.name} (${job.id}) — ${job.lastError}`)
        }
      }
    }
  }

  async stop() {
    this.running = false
    if (this.interval) clearInterval(this.interval)
    // 等待进行中的任务完成（最多 5 秒）
    const deadline = Date.now() + 5000
    while (this.processing.length > 0 && Date.now() < deadline) {
      await new Promise(r => setTimeout(r, 100))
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

let queueInstance: QueueDriver | null = null

export async function initQueue(): Promise<QueueDriver> {
  if (queueInstance) return queueInstance

  const redisUrl = process.env.REDIS_URL
  if (redisUrl) {
    try {
      const { Queue: BullQueue, Worker } = await import('bullmq')
      const { default: Redis } = await import('ioredis')
      const connection = new Redis(redisUrl, { maxRetriesPerRequest: 3, enableReadyCheck: true })

      const q: QueueDriver = {
        driverType: 'bullmq',
        _queue: new BullQueue('dotcms-jobs', {
          connection,
          defaultJobOptions: {
            removeOnComplete: { count: 100 },  // 保留最近 100 个完成任务
            removeOnFail: { count: 500 },       // 保留最近 500 个失败任务（便于排查）
            attempts: 3,
            backoff: { type: 'exponential', delay: 1000 },
          },
        }),
        _workers: [] as any[],
        async init() {},
        async add(name, data, opts) {
          await (this as any)._queue.add(name, data, {
            delay: opts?.delay,
            attempts: opts?.attempts ?? 3,
            backoff: opts?.backoff ?? { type: 'exponential', delay: 1000 },
          })
        },
        register(name, handler, concurrency = 1) {
          const worker = new Worker('dotcms-jobs', async (job) => {
            if (job.name === name) await handler(job.data)
          }, {
            connection,
            concurrency,
            limiter: { max: 20, duration: 1000 },  // 全局限速
          })
          worker.on('failed', (job, err) => {
            logger.error(`[Queue:BullMQ] 任务失败: ${job?.name} (${job?.id}) — ${err.message}`)
          })
          ;(this as any)._workers.push(worker)
        },
        start() { logger.info('[Queue] BullMQ 工作者已启动') },
        async stop() {
          for (const w of (this as any)._workers) await w.close()
          await (this as any)._queue.close()
        },
      }
      queueInstance = q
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
  if (!queueInstance) throw new Error('队列未初始化')
  return queueInstance
}
