/**
 * OpenTelemetry 分布式追踪集成
 *
 * 功能：
 *   - W3C Trace Context 传播（traceparent / tracestate）
 *   - HTTP 请求自动 span 创建
 *   - 数据库查询 span（可选）
 *   - 导出到 Jaeger / Zipkin / OTLP Collector
 *
 * 使用方式：
 *   import { otelMiddleware, getTracer } from './services/otel'
 *   app.use('*', otelMiddleware())
 *
 * 环境变量：
 *   OTEL_ENABLED=true                    — 启用追踪（默认 false）
 *   OTEL_SERVICE_NAME=dotcms-api         — 服务名
 *   OTEL_EXPORTER_OTLP_ENDPOINT=http://jaeger:4318  — OTLP 端点
 *   OTEL_EXPORTER_JAEGER_ENDPOINT=http://jaeger:14268/api/traces  — Jaeger 端点
 */
import type { Context, Next } from 'hono'

// ========== 配置 ==========

interface OtelConfig {
  enabled: boolean
  serviceName: string
  exporterEndpoint: string
  exporterType: 'otlp' | 'jaeger' | 'none'
  sampleRate: number
}

function loadConfig(): OtelConfig {
  return {
    enabled: process.env.OTEL_ENABLED === 'true',
    serviceName: process.env.OTEL_SERVICE_NAME || 'dotcms-api',
    exporterEndpoint: process.env.OTEL_EXPORTER_OTLP_ENDPOINT || process.env.OTEL_EXPORTER_JAEGER_ENDPOINT || '',
    exporterType: (process.env.OTEL_EXPORTER_TYPE || 'otlp') as OtelConfig['exporterType'],
    sampleRate: parseFloat(process.env.OTEL_SAMPLE_RATE || '1.0'),
  }
}

const config = loadConfig()

// ========== Span 管理 ==========

interface Span {
  traceId: string
  spanId: string
  parentSpanId?: string
  name: string
  startTime: number
  endTime?: number
  attributes: Record<string, unknown>
  status: 'ok' | 'error'
  statusMessage?: string
  events: Array<{ name: string; time: number; attributes?: Record<string, unknown> }>
}

const spans: Span[] = []
const MAX_SPANS_BUFFER = 10_000

/** 生成 16 字节 hex trace ID */
function generateTraceId(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** 生成 8 字节 hex span ID */
function generateSpanId(): string {
  const bytes = new Uint8Array(8)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * 解析 W3C traceparent 头
 * 格式: 00-traceId-spanId-flags
 */
function parseTraceParent(header: string): { traceId: string; parentSpanId: string; sampled: boolean } | null {
  const parts = header.split('-')
  if (parts.length !== 4 || parts[0] !== '00') return null
  const traceId = parts[1]
  const parentSpanId = parts[2]
  const sampled = (parseInt(parts[3], 16) & 1) === 1
  if (traceId.length !== 32 || parentSpanId.length !== 16) return null
  return { traceId, parentSpanId, sampled }
}

/**
 * 创建 traceparent 头值
 */
function formatTraceParent(traceId: string, spanId: string, sampled: boolean): string {
  return `00-${traceId}-${spanId}-${sampled ? '01' : '00'}`
}

// ========== Tracer ==========

class SimpleTracer {
  private config: OtelConfig

  constructor(config: OtelConfig) {
    this.config = config
  }

  /** 创建新 span */
  startSpan(name: string, parent?: { traceId: string; parentSpanId: string }): Span {
    const traceId = parent?.traceId || generateTraceId()
    const spanId = generateSpanId()

    const span: Span = {
      traceId,
      spanId,
      parentSpanId: parent?.parentSpanId,
      name,
      startTime: Date.now(),
      attributes: {},
      status: 'ok',
      events: [],
    }

    spans.push(span)
    if (spans.length > MAX_SPANS_BUFFER) spans.shift()

    return span
  }

  /** 结束 span */
  endSpan(span: Span, error?: unknown): void {
    span.endTime = Date.now()
    if (error instanceof Error) {
      span.status = 'error'
      span.statusMessage = error.message
      span.attributes['error.type'] = error.constructor.name
      span.attributes['error.message'] = error.message
    } else if (error) {
      span.status = 'error'
      span.statusMessage = String(error)
    }
  }

  /** 添加 span 事件 */
  addEvent(span: Span, name: string, attributes?: Record<string, unknown>): void {
    span.events.push({ name, time: Date.now(), attributes })
  }

  /** 导出 spans 到 OTLP/Jaeger */
  async exportSpans(): Promise<void> {
    if (!this.config.enabled || !this.config.exporterEndpoint || spans.length === 0) return

    const batch = spans.splice(0, spans.length)
    if (batch.length === 0) return

    try {
      if (this.config.exporterType === 'otlp') {
        await this.exportOtlp(batch)
      } else if (this.config.exporterType === 'jaeger') {
        await this.exportJaeger(batch)
      }
    } catch (err) {
      // 导出失败不阻断业务
      console.error('[OTel] Export failed:', err)
    }
  }

  private async exportOtlp(batch: Span[]): Promise<void> {
    const payload = {
      resourceSpans: [{
        resource: {
          attributes: [
            { key: 'service.name', value: { stringValue: this.config.serviceName } },
            { key: 'service.version', value: { stringValue: '4.0.0' } },
          ],
        },
        scopeSpans: [{
          scope: { name: 'dotcms' },
          spans: batch.map((s) => ({
            traceId: s.traceId,
            spanId: s.spanId,
            parentSpanId: s.parentSpanId || '',
            name: s.name,
            startTimeUnixNano: s.startTime * 1_000_000,
            endTimeUnixNano: (s.endTime || s.startTime) * 1_000_000,
            status: { code: s.status === 'ok' ? 1 : 2, message: s.statusMessage || '' },
            attributes: Object.entries(s.attributes).map(([k, v]) => ({
              key: k,
              value: { stringValue: String(v) },
            })),
          })),
        }],
      }],
    }

    await fetch(`${this.config.exporterEndpoint}/v1/traces`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    })
  }

  private async exportJaeger(batch: Span[]): Promise<void> {
    const payload = {
      spans: batch.map((s) => ({
        traceID: s.traceId,
        spanID: s.spanId,
        parentSpanID: s.parentSpanId || '',
        operationName: s.name,
        startTime: s.startTime * 1000,
        duration: ((s.endTime || s.startTime) - s.startTime) * 1000,
        tags: Object.entries(s.attributes).map(([k, v]) => ({ key: k, value: String(v), type: 'string' })),
        logs: s.events.map((e) => ({
          timestamp: e.time * 1000,
          fields: [{ key: 'event', value: e.name }, ...Object.entries(e.attributes || {}).map(([k, v]) => ({ key: k, value: String(v) }))],
        })),
        process: { serviceName: this.config.serviceName, tags: [] },
      })),
    }

    await fetch(this.config.exporterEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    })
  }

  /** 获取当前 buffer 中的 span 数量 */
  getBufferedSpanCount(): number {
    return spans.length
  }
}

export const tracer = new SimpleTracer(config)

/** 获取 tracer 实例 */
export function getTracer(): SimpleTracer {
  return tracer
}

// ========== Hono 中间件 ==========

/**
 * OpenTelemetry 追踪中间件
 *
 * 为每个 HTTP 请求创建 span，自动传播 W3C traceparent。
 */
export function otelMiddleware() {
  return async (c: Context, next: Next) => {
    if (!config.enabled) return next()

    // 采样决策
    if (Math.random() > config.sampleRate) return next()

    // 解析上游 trace context
    const traceParent = c.req.header('traceparent')
    const parent = traceParent ? parseTraceParent(traceParent) : null

    const spanName = `${c.req.method} ${c.req.path}`
    const span = tracer.startSpan(spanName, parent || undefined)

    // 设置请求属性
    span.attributes['http.method'] = c.req.method
    span.attributes['http.url'] = c.req.url
    span.attributes['http.target'] = c.req.path
    span.attributes['http.host'] = c.req.header('host') || ''
    span.attributes['http.user_agent'] = c.req.header('user-agent') || ''
    span.attributes['http.request_id'] = c.get('requestId') || ''

    // 注入 trace context 到 Hono context
    c.set('traceId', span.traceId)
    c.set('spanId', span.spanId)

    try {
      await next()

      // 记录响应状态
      span.attributes['http.status_code'] = c.res.status
      if (c.res.status >= 400) {
        span.status = 'error'
        span.statusMessage = `HTTP ${c.res.status}`
      }
    } catch (err) {
      tracer.endSpan(span, err)
      throw err
    } finally {
      tracer.endSpan(span)

      // 注入 traceparent 到响应头（用于调试）
      c.header('traceparent', formatTraceParent(span.traceId, span.spanId, true))
      c.header('X-Trace-Id', span.traceId)
    }
  }
}

/**
 * 定期导出 spans（每 30 秒）
 */
setInterval(() => {
  tracer.exportSpans().catch(() => {})
}, 30_000).unref()

// ========== 扩展 Hono Context ==========
declare module 'hono' {
  interface ContextVariableMap {
    traceId: string
    spanId: string
  }
}
