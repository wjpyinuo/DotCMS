/**
 * Prometheus Metrics 端点
 *
 * 暴露基础运行指标：
 * - HTTP 请求计数/延迟
 * - 活跃连接数
 * - 内存使用
 * - 进程运行时间
 */
import { Hono } from 'hono'

// 简单的内存指标收集器（无需 prom-client 依赖）
const metrics = {
  httpRequests: new Map<string, number>(),
  httpRequestDuration: new Map<string, number[]>(),
  activeConnections: 0,
  startTime: Date.now(),
}

// 定期清理过期延迟数据（每 5 分钟）
setInterval(() => {
  for (const [key, durations] of metrics.httpRequestDuration) {
    if (durations.length > 1000) {
      metrics.httpRequestDuration.set(key, durations.slice(-500))
    }
  }
}, 5 * 60_000).unref()

/**
 * 记录 HTTP 请求
 */
export function recordRequest(method: string, path: string, statusCode: number, durationMs: number) {
  // 归一化路径：去除 UUID/数字参数，减少基数
  const normalizedPath = path
    .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '/:id')
    .replace(/\/\d+/g, '/:id')

  const key = `${method}_${normalizedPath}_${statusCode}`
  metrics.httpRequests.set(key, (metrics.httpRequests.get(key) || 0) + 1)

  const durationKey = `${method}_${normalizedPath}`
  if (!metrics.httpRequestDuration.has(durationKey)) {
    metrics.httpRequestDuration.set(durationKey, [])
  }
  const durations = metrics.httpRequestDuration.get(durationKey)!
  durations.push(durationMs)
  // 只保留最近 1000 个
  if (durations.length > 1000) durations.splice(0, durations.length - 1000)
}

export function incrementConnections() { metrics.activeConnections++ }
export function decrementConnections() { metrics.activeConnections = Math.max(0, metrics.activeConnections - 1) }

/**
 * 计算百分位数
 */
function percentile(arr: number[], p: number): number {
  if (arr.length === 0) return 0
  const sorted = [...arr].sort((a, b) => a - b)
  const idx = Math.ceil(p / 100 * sorted.length) - 1
  return Math.round(sorted[Math.max(0, idx)] * 100) / 100
}

/**
 * 生成 Prometheus 格式指标
 */
async function formatPrometheus(): Promise<string> {
  const lines: string[] = []
  const mem = process.memoryUsage()

  // 进程信息
  lines.push('# HELP dotcms_process_uptime_seconds Process uptime in seconds')
  lines.push('# TYPE dotcms_process_uptime_seconds gauge')
  lines.push(`dotcms_process_uptime_seconds ${Math.round(process.uptime())}`)

  // 内存
  lines.push('# HELP dotcms_process_memory_bytes Process memory usage')
  lines.push('# TYPE dotcms_process_memory_bytes gauge')
  lines.push(`dotcms_process_memory_bytes{type="rss"} ${mem.rss}`)
  lines.push(`dotcms_process_memory_bytes{type="heap_used"} ${mem.heapUsed}`)
  lines.push(`dotcms_process_memory_bytes{type="heap_total"} ${mem.heapTotal}`)

  // 活跃连接
  lines.push('# HELP dotcms_active_connections Number of active connections')
  lines.push('# TYPE dotcms_active_connections gauge')
  lines.push(`dotcms_active_connections ${metrics.activeConnections}`)

  // 数据库连接池（Prisma）
  try {
    const { getPoolMetrics } = await import('@dotcms/db')
    const pool = await getPoolMetrics()

    lines.push('# HELP dotcms_db_pool_active Active database connections')
    lines.push('# TYPE dotcms_db_pool_active gauge')
    lines.push(`dotcms_db_pool_active ${pool.active}`)

    lines.push('# HELP dotcms_db_pool_idle Idle database connections')
    lines.push('# TYPE dotcms_db_pool_idle gauge')
    lines.push(`dotcms_db_pool_idle ${pool.idle}`)

    lines.push('# HELP dotcms_db_pool_waiting Waiting for connection')
    lines.push('# TYPE dotcms_db_pool_waiting gauge')
    lines.push(`dotcms_db_pool_waiting ${pool.waiting}`)

    lines.push('# HELP dotcms_db_pool_total Total connections opened')
    lines.push('# TYPE dotcms_db_pool_total counter')
    lines.push(`dotcms_db_pool_total ${pool.total}`)
  } catch { /* 指标不可用 */ }

  // Redis 连接状态
  try {
    const { getRedisClient } = await import('./cache')
    const redis = getRedisClient()
    if (redis) {
      lines.push('# HELP dotcms_redis_connected Redis connection status')
      lines.push('# TYPE dotcms_redis_connected gauge')
      lines.push(`dotcms_redis_connected ${redis.status === 'ready' ? 1 : 0}`)
    }
  } catch { /* Redis 不可用 */ }

  // HTTP 请求计数
  lines.push('# HELP dotcms_http_requests_total Total HTTP requests')
  lines.push('# TYPE dotcms_http_requests_total counter')
  for (const [key, count] of metrics.httpRequests) {
    const [method, ...rest] = key.split('_')
    const status = rest.pop()!
    const path = rest.join('_')
    lines.push(`dotcms_http_requests_total{method="${method}",path="${path}",status="${status}"} ${count}`)
  }

  // HTTP 延迟百分位数
  lines.push('# HELP dotcms_http_request_duration_ms HTTP request duration in milliseconds')
  lines.push('# TYPE dotcms_http_request_duration_ms summary')
  for (const [key, durations] of metrics.httpRequestDuration) {
    const [method, ...rest] = key.split('_')
    const path = rest.join('_')
    lines.push(`dotcms_http_request_duration_ms{method="${method}",path="${path}",quantile="0.5"} ${percentile(durations, 50)}`)
    lines.push(`dotcms_http_request_duration_ms{method="${method}",path="${path}",quantile="0.95"} ${percentile(durations, 95)}`)
    lines.push(`dotcms_http_request_duration_ms{method="${method}",path="${path}",quantile="0.99"} ${percentile(durations, 99)}`)
  }

  return lines.join('\n') + '\n'
}

export const metricsRoutes = new Hono()
  .get('/metrics', async (c) => {
    return c.text(await formatPrometheus(), 200, {
      'Content-Type': 'text/plain; version=0.0.4; charset=utf-8',
    })
  })
