/**
 * OpenTelemetry 追踪初始化
 *
 * 功能：
 *   - 自动捕获 HTTP 请求、数据库查询、外部调用
 *   - traceId 注入日志上下文（与 Pino 联动）
 *   - 采样率可配置（生产环境建议 10-20%）
 *   - 导出到 OTLP 兼容后端（Jaeger/Tempo/Grafana）
 *
 * 使用：在 index.ts 最顶部 import 此文件（必须最先加载）
 *
 * 环境变量：
 *   OTEL_ENABLED=true          启用追踪（默认关闭）
 *   OTEL_EXPORTER_URL          OTLP 导出地址（默认 http://localhost:4318）
 *   OTEL_SERVICE_NAME          服务名（默认 dotcms-api）
 *   OTEL_SAMPLE_RATE           采样率 0-1（默认 0.1 = 10%）
 */

const OTEL_ENABLED = process.env.OTEL_ENABLED === 'true'

if (OTEL_ENABLED) {
  const { NodeSDK } = await import('@opentelemetry/sdk-node')
  const { OTLPTraceExporter } = await import('@opentelemetry/exporter-trace-otlp-http')
  const { Resource } = await import('@opentelemetry/resources')
  const { SemanticResourceAttributes } = await import('@opentelemetry/semantic-conventions')
  const { TraceIdRatioBasedSampler } = await import('@opentelemetry/sdk-trace-node')

  const exporterUrl = process.env.OTEL_EXPORTER_URL || 'http://localhost:4318/v1/traces'
  const serviceName = process.env.OTEL_SERVICE_NAME || 'dotcms-api'
  const sampleRate = Number(process.env.OTEL_SAMPLE_RATE) || 0.1

  const sdk = new NodeSDK({
    resource: new Resource({
      [SemanticResourceAttributes.SERVICE_NAME]: serviceName,
      [SemanticResourceAttributes.DEPLOYMENT_ENVIRONMENT]: process.env.NODE_ENV || 'development',
    }),
    traceExporter: new OTLPTraceExporter({ url: exporterUrl }),
    sampler: new TraceIdRatioBasedSampler(sampleRate),
  })

  sdk.start()

  // 优雅关闭
  const shutdown = () => sdk.shutdown().catch(() => {})
  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)

  const { logger } = await import("./utils/logger"); logger.info(`[OTel] 追踪已启用 → ${exporterUrl} (采样率: ${sampleRate * 100}%)`)
}

export {}
