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
}

/**
 * 记录 HTTP 请求
 */
export function recordRequest(method: string, path: string, statusCode: number, durationMs: number) {
  const key = `${method}_${path}_${statusCode}`
  metrics.httpRequests.set(key, (metrics.httpRequests.get(key) || 0) + 1)

  const durationKey = `${method}_${path}`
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
 * 生成 Prometheus 格式指标
 */
function formatPrometheus(): string {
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

  // HTTP 请求计数
  lines.push('# HELP dotcms_http_requests_total Total HTTP requests')
  lines.push('# TYPE dotcms_http_requests_total counter')
  for (const [key, count] of metrics.httpRequests) {
    const [method, path, status] = key.split('_')
    lines.push(`dotcms_http_requests_total{method="${method}",path="${path}",status="${status}"} ${count}`)
  }

  return lines.join('\n') + '\n'
}

export const metricsRoutes = new Hono()
  .get('/metrics', (c) => {
    return c.text(formatPrometheus(), 200, {
      'Content-Type': 'text/plain; version=0.0.4; charset=utf-8',
    })
  })
