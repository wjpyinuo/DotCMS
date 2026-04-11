/**
 * Prometheus Metrics 端点
 *
 * 暴露 /metrics 给 Prometheus 抓取，指标包括：
 *   - HTTP 请求计数 / 延迟直方图
 *   - 活跃连接数
 *   - Redis 连接状态
 *   - 内存 / CPU 使用
 *
 * 使用方式：
 *   app.route('/metrics', metricsRoutes())
 *   prometheus.yml → scrape_configs: targets: ['api:3000/metrics']
 */
import { Hono } from 'hono'
import { logger } from '../utils/logger'

// ---- 简易指标收集器（无外部依赖） ----

interface MetricEntry {
  name: string
  type: 'counter' | 'gauge' | 'histogram'
  help: string
  value?: number
  labels?: Record<string, string>
  buckets?: number[]
  counts?: number[]
  sum?: number
}

const metrics: Map<string, MetricEntry> = new Map()
const httpRequestCounts: Map<string, number> = new Map()
const httpRequestDurations: Map<string, number[]> = new Map()

/** 递增 HTTP 请求计数 */
export function recordRequest(method: string, path: string, status: number, durationMs: number) {
  const labelKey = `${method}_${normalizePath(path)}_${Math.floor(status / 100)}xx`
  httpRequestCounts.set(labelKey, (httpRequestCounts.get(labelKey) || 0) + 1)

  if (!httpRequestDurations.has(labelKey)) httpRequestDurations.set(labelKey, [])
  httpRequestDurations.get(labelKey)!.push(durationMs)
}

/** 设置 Gauge 指标 */
export function setGauge(name: string, value: number, labels?: Record<string, string>) {
  const key = labels ? `${name}{${Object.entries(labels).map(([k, v]) => `${k}="${v}"`).join(',')}}` : name
  metrics.set(key, { name, type: 'gauge', help: '', value, labels })
}

/** 将路径参数归一化（/articles/123 → /articles/:id） */
function normalizePath(path: string): string {
  return path
    .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '/:uuid')
    .replace(/\/[0-9A-HJKMNP-TV-Z]{26}/gi, '/:ulid')
    .replace(/\/\d+/g, '/:id')
}

/** 生成 Prometheus 文本格式 */
function generatePrometheusText(): string {
  const lines: string[] = []

  // HTTP 请求计数
  lines.push('# HELP http_requests_total Total HTTP requests')
  lines.push('# TYPE http_requests_total counter')
  for (const [key, count] of httpRequestCounts) {
    const [method, path, status] = key.split('_')
    lines.push(`http_requests_total{method="${method}",path="${path}",status="${status}"} ${count}`)
  }

  // HTTP 请求延迟（近似直方图）
  lines.push('')
  lines.push('# HELP http_request_duration_ms HTTP request duration in milliseconds')
  lines.push('# TYPE http_request_duration_ms histogram')
  for (const [key, durations] of httpRequestDurations) {
    const [method, path, status] = key.split('_')
    const sorted = [...durations].sort((a, b) => a - b)
    const sum = sorted.reduce((a, b) => a + b, 0)
    const count = sorted.length
    const buckets = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000]
    for (const bucket of buckets) {
      const leCount = sorted.filter((d) => d <= bucket).length
      lines.push(`http_request_duration_ms_bucket{method="${method}",path="${path}",status="${status}",le="${bucket}"} ${leCount}`)
    }
    lines.push(`http_request_duration_ms_bucket{method="${method}",path="${path}",status="${status}",le="+Inf"} ${count}`)
    lines.push(`http_request_duration_ms_sum{method="${method}",path="${path}",status="${status}"} ${sum}`)
    lines.push(`http_request_duration_ms_count{method="${method}",path="${path}",status="${status}"} ${count}`)
  }

  // 自定义 Gauge 指标
  for (const [, entry] of metrics) {
    lines.push('')
    lines.push(`# HELP ${entry.name}`)
    lines.push(`# TYPE ${entry.name} gauge`)
    const labelStr = entry.labels
      ? `{${Object.entries(entry.labels).map(([k, v]) => `${k}="${v}"`).join(',')}}`
      : ''
    lines.push(`${entry.name}${labelStr} ${entry.value}`)
  }

  // 进程指标
  const mem = process.memoryUsage()
  lines.push('')
  lines.push('# HELP process_resident_memory_bytes Resident memory size in bytes')
  lines.push('# TYPE process_resident_memory_bytes gauge')
  lines.push(`process_resident_memory_bytes ${mem.rss}`)
  lines.push('# HELP process_heap_bytes Heap size in bytes')
  lines.push('# TYPE process_heap_bytes gauge')
  lines.push(`process_heap_bytes ${mem.heapUsed}`)
  lines.push('# HELP process_uptime_seconds Process uptime in seconds')
  lines.push('# TYPE process_uptime_seconds gauge')
  lines.push(`process_uptime_seconds ${process.uptime()}`)

  return lines.join('\n') + '\n'
}

/** 清理旧数据，防止内存泄漏 */
setInterval(() => {
  // 保留最近 1000 个数据点
  for (const [key, durations] of httpRequestDurations) {
    if (durations.length > 1000) {
      httpRequestDurations.set(key, durations.slice(-500))
    }
  }
}, 60_000).unref()

export function metricsRoutes() {
  return new Hono()
    .get('/metrics', (c) => {
      const text = generatePrometheusText()
      return c.text(text, 200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' })
    })
}
