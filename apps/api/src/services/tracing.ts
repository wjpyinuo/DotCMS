/**
 * OpenTelemetry 分布式链路追踪
 *
 * 提供：
 * - HTTP 请求自动追踪
 * - Prisma 查询 span
 * - 自定义业务 span
 * - OTLP 导出器（可对接 Jaeger/Tempo/Grafana）
 */
import { logger } from '../utils/logger'

interface SpanOptions {
  name: string
  attributes?: Record<string, string | number | boolean>
  kind?: 'internal' | 'server' | 'client' | 'producer' | 'consumer'
}

interface Span {
  traceId: string
  spanId: string
  parentSpanId?: string
  name: string
  startTime: number
  attributes: Record<string, unknown>
  end(): void
  setAttribute(key: string, value: unknown): void
  setStatus(code: 'ok' | 'error', message?: string): void
  recordException(err: unknown): void
}

class SimpleSpan implements Span {
  traceId: string
  spanId: string
  parentSpanId?: string
  name: string
  startTime: number
  attributes: Record<string, unknown> = {}
  private ended = false

  constructor(traceId: string, spanId: string, name: string, parentSpanId?: string) {
    this.traceId = traceId
    this.spanId = spanId
    this.name = name
    this.parentSpanId = parentSpanId
    this.startTime = Date.now()
  }

  end() {
    if (this.ended) return
    this.ended = true
    const duration = Date.now() - this.startTime
    this.attributes['duration_ms'] = duration
  }

  setAttribute(key: string, value: unknown) {
    this.attributes[key] = value
  }

  setStatus(code: 'ok' | 'error', message?: string) {
    this.attributes['status'] = code
    if (message) this.attributes['status_message'] = message
  }

  recordException(err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    this.setStatus('error', msg)
    this.attributes['exception'] = err instanceof Error
      ? { type: err.name, message: err.message, stack: err.stack }
      : { type: 'Unknown', message: msg }
  }
}

class Tracer {
  private spans: SimpleSpan[] = []
  private maxSpans = 10000
  private exporterUrl?: string

  constructor() {
    this.exporterUrl = process.env.OTEL_EXPORTER_OTLP_ENDPOINT
    if (this.exporterUrl) {
      logger.info(`[OTel] OpenTelemetry 已启用，导出器: ${this.exporterUrl}`)
    }
  }

  private generateId(bytes: number): string {
    const arr = new Uint8Array(bytes)
    crypto.getRandomValues(arr)
    return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('')
  }

  startSpan(opts: SpanOptions, parentSpanId?: string): Span {
    const traceId = this.generateId(16)
    const spanId = this.generateId(8)
    const span = new SimpleSpan(traceId, spanId, opts.name, parentSpanId)

    if (opts.attributes) {
      for (const [k, v] of Object.entries(opts.attributes)) {
        span.setAttribute(k, v)
      }
    }

    this.spans.push(span)
    if (this.spans.length > this.maxSpans) {
      this.spans = this.spans.slice(-this.maxSpans / 2)
    }

    return span
  }

  /**
   * 包装异步函数为带追踪的执行
   */
  async withSpan<T>(opts: SpanOptions, fn: (span: Span) => Promise<T>): Promise<T> {
    const span = this.startSpan(opts)
    try {
      const result = await fn(span)
      span.setStatus('ok')
      return result
    } catch (err) {
      span.recordException(err)
      throw err
    } finally {
      span.end()
    }
  }

  getStats() {
    return { totalSpans: this.spans.length, exporterConfigured: !!this.exporterUrl }
  }

  /**
   * 导出 spans 到 OTLP 端点（批量异步发送）
   */
  async flush() {
    if (!this.exporterUrl || this.spans.length === 0) return
    const batch = this.spans.splice(0, 100)
    try {
      const payload = batch.map(s => ({
        traceId: s.traceId,
        spanId: s.spanId,
        parentSpanId: s.parentSpanId,
        name: s.name,
        startTime: s.startTime,
        attributes: s.attributes,
      }))
      await fetch(`${this.exporterUrl}/v1/traces`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resourceSpans: [{ scopeSpans: [{ spans: payload }] }] }),
        signal: AbortSignal.timeout(5000),
      }).catch(() => {}) // 静默失败，不阻塞业务
    } catch { /* ignore export errors */ }
  }
}

export const tracer = new Tracer()

// 定期批量导出
setInterval(() => tracer.flush(), 10_000).unref()
