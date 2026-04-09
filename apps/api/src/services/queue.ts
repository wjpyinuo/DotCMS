/**
 * 任务队列 — BullMQ / 内存自动降级
 */
import { logger } from '../utils/logger'

type JobHandler = (data: any) => Promise<void>

interface QueueDriver {
  add(name: string, data: any, opts?: { delay?: number; attempts?: number }): Promise<void>
  register(name: string, handler: JobHandler, concurrency?: number): void
  start(): void
  stop(): Promise<void>
  init(): Promise<void>
  readonly driverType: string
}

class MemoryQueue implements QueueDriver {
  driverType = 'memory'
  private handlers = new Map<string, JobHandler>()
  private jobs: { name: string; data: any; handler: JobHandler }[] = []
  private running = false
  private interval: ReturnType<typeof setInterval> | null = null

  async init() {}

  async add(name: string, data: any, opts?: { delay?: number }) {
    const handler = this.handlers.get(name)
    if (!handler) { logger.warn(`[Queue] 无处理器: ${name}`); return }
    if (opts?.delay) {
      setTimeout(() => this.jobs.push({ name, data, handler }), opts.delay)
    } else {
      this.jobs.push({ name, data, handler })
    }
  }

  register(name: string, handler: JobHandler) {
    this.handlers.set(name, handler)
    logger.debug(`[Queue] 注册处理器: ${name}`)
  }

  start() {
    this.running = true
    this.interval = setInterval(async () => {
      while (this.running && this.jobs.length > 0) {
        const job = this.jobs.shift()!
        try { await job.handler(job.data) }
        catch (err) { logger.error(`[Queue] 任务失败: ${job.name}`, err) }
      }
    }, 100)
  }

  async stop() {
    this.running = false
    if (this.interval) clearInterval(this.interval)
  }
}

let queueInstance: QueueDriver | null = null

export async function initQueue(): Promise<QueueDriver> {
  if (queueInstance) return queueInstance

  const redisUrl = process.env.REDIS_URL
  if (redisUrl) {
    try {
      const { Queue: BullQueue, Worker } = await import('bullmq')
      const { default: Redis } = await import('ioredis')
      const connection = new Redis(redisUrl, { maxRetriesPerRequest: 3 })

      const q: QueueDriver = {
        driverType: 'bullmq',
        _queue: new BullQueue('dotcms-jobs', { connection }),
        _workers: [] as any[],
        async init() {},
        async add(name, data, opts) {
          await (this as any)._queue.add(name, data, { delay: opts?.delay, attempts: opts?.attempts ?? 3 })
        },
        register(name, handler, concurrency = 1) {
          const worker = new Worker('dotcms-jobs', async (job) => {
            if (job.name === name) await handler(job.data)
          }, { connection, concurrency })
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
    } catch {
      queueInstance = new MemoryQueue()
      logger.info('[Queue] BullMQ 不可用，使用内存队列')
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
