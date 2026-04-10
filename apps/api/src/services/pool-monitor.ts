/**
 * Prisma 连接池监控
 *
 * 暴露连接池指标，防止连接泄漏：
 * - 活跃连接数
 * - 空闲连接数
 * - 等待队列长度
 * - 连接创建/释放计数
 * - 连接泄漏检测（超时告警）
 */
import { logger } from '../utils/logger'

interface PoolMetrics {
  active: number
  idle: number
  waiting: number
  totalCreated: number
  totalReleased: number
  avgAcquireMs: number
  maxAcquireMs: number
  leakSuspects: number
}

interface AcquiredConnection {
  id: string
  acquiredAt: number
  caller: string
}

class ConnectionPoolMonitor {
  private metrics: PoolMetrics = {
    active: 0, idle: 0, waiting: 0,
    totalCreated: 0, totalReleased: 0,
    avgAcquireMs: 0, maxAcquireMs: 0,
    leakSuspects: 0,
  }
  private activeConnections = new Map<string, AcquiredConnection>()
  private acquireTimes: number[] = []
  private leakThresholdMs = 30_000 // 30s 未释放视为泄漏嫌疑

  onAcquire(connId: string, caller: string) {
    this.metrics.active++
    this.metrics.totalCreated++
    this.activeConnections.set(connId, { id: connId, acquiredAt: Date.now(), caller })
  }

  onRelease(connId: string) {
    const conn = this.activeConnections.get(connId)
    if (conn) {
      const duration = Date.now() - conn.acquiredAt
      this.acquireTimes.push(duration)
      if (this.acquireTimes.length > 1000) this.acquireTimes = this.acquireTimes.slice(-500)
      this.metrics.avgAcquireMs = this.acquireTimes.reduce((a, b) => a + b, 0) / this.acquireTimes.length
      this.metrics.maxAcquireMs = Math.max(this.metrics.maxAcquireMs, duration)
      this.activeConnections.delete(connId)
    }
    this.metrics.active = Math.max(0, this.metrics.active - 1)
    this.metrics.totalReleased++
  }

  /**
   * 泄漏检测 — 检查长时间未释放的连接
   */
  checkLeaks(): AcquiredConnection[] {
    const now = Date.now()
    const suspects: AcquiredConnection[] = []
    for (const [, conn] of this.activeConnections) {
      if (now - conn.acquiredAt > this.leakThresholdMs) {
        suspects.push(conn)
        logger.warn(`[DB Pool] 连接泄漏嫌疑: ${conn.id} (持有 ${(now - conn.acquiredAt) / 1000}s, 调用方: ${conn.caller})`)
      }
    }
    this.metrics.leakSuspects = suspects.length
    return suspects
  }

  getMetrics(): PoolMetrics {
    this.checkLeaks()
    return { ...this.metrics }
  }

  /**
   * Prometheus 格式输出
   */
  toPrometheus(): string {
    const m = this.getMetrics()
    return [
      '# HELP prisma_pool_active_connections Active database connections',
      '# TYPE prisma_pool_active_connections gauge',
      `prisma_pool_active_connections ${m.active}`,
      '# HELP prisma_pool_idle_connections Idle database connections',
      '# TYPE prisma_pool_idle_connections gauge',
      `prisma_pool_idle_connections ${m.idle}`,
      '# HELP prisma_pool_waiting_queries Queries waiting for connection',
      '# TYPE prisma_pool_waiting_queries gauge',
      `prisma_pool_waiting_queries ${m.waiting}`,
      '# HELP prisma_pool_total_created Total connections created',
      '# TYPE prisma_pool_total_created counter',
      `prisma_pool_total_created ${m.totalCreated}`,
      '# HELP prisma_pool_acquire_duration_ms Connection acquire duration',
      '# TYPE prisma_pool_acquire_duration_ms gauge',
      `prisma_pool_acquire_duration_ms_avg ${m.avgAcquireMs.toFixed(2)}`,
      `prisma_pool_acquire_duration_ms_max ${m.maxAcquireMs}`,
      '# HELP prisma_pool_leak_suspects Suspected leaked connections',
      '# TYPE prisma_pool_leak_suspects gauge',
      `prisma_pool_leak_suspects ${m.leakSuspects}`,
    ].join('\n') + '\n'
  }
}

export const poolMonitor = new ConnectionPoolMonitor()

// 定期泄漏检查（每 30 秒）
setInterval(() => poolMonitor.checkLeaks(), 30_000).unref()
