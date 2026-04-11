/**
 * k6 负载测试 — DotCMS API 基准性能
 *
 * 用法:
 *   k6 run --vus 50 --duration 30s tests/load/api-baseline.js
 *   k6 run --vus 200 --duration 60s --stage 10s:50 --stage 30s:200 tests/load/api-baseline.js
 *
 * 阈值说明:
 *   p95 < 500ms  — 95% 请求在 500ms 内完成
 *   error rate < 1% — 错误率低于 1%
 */
import http from 'k6/http'
import { check, sleep } from 'k6'
import { Rate, Trend } from 'k6/metrics'

// ---- 自定义指标 ----
const errorRate = new Rate('errors')
const apiLatency = new Trend('api_latency', true)

// ---- 配置 ----
const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000'

export const options = {
  stages: [
    { duration: '10s', target: 20 },   // 预热
    { duration: '30s', target: 50 },   // 稳态
    { duration: '10s', target: 100 },  // 峰值
    { duration: '10s', target: 0 },    // 回收
  ],
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<1000'],
    errors: ['rate<0.01'],
    api_latency: ['p(95)<500'],
  },
}

export default function () {
  // 1. Health check
  {
    const res = http.get(`${BASE_URL}/health`)
    check(res, {
      'health 200': (r) => r.status === 200,
      'health < 100ms': (r) => r.timings.duration < 100,
    })
    errorRate.add(res.status !== 200)
  }

  // 2. 文章列表
  {
    const res = http.get(`${BASE_URL}/api/v1/articles?page=1&pageSize=20`)
    const ok = check(res, {
      'articles 200': (r) => r.status === 200,
      'articles < 500ms': (r) => r.timings.duration < 500,
      'articles has items': (r) => {
        try { return JSON.parse(r.body).data !== undefined } catch { return false }
      },
    })
    errorRate.add(!ok)
    apiLatency.add(res.timings.duration)
  }

  // 3. GraphQL 查询
  {
    const payload = JSON.stringify({
      query: '{ articles(page: 1, pageSize: 10) { items { id title } pagination { total } } }',
    })
    const res = http.post(`${BASE_URL}/api/graphql`, payload, {
      headers: { 'Content-Type': 'application/json' },
    })
    check(res, {
      'graphql 200': (r) => r.status === 200,
      'graphql < 800ms': (r) => r.timings.duration < 800,
    })
    errorRate.add(res.status !== 200)
    apiLatency.add(res.timings.duration)
  }

  // 4. 分类列表
  {
    const res = http.get(`${BASE_URL}/api/v1/categories`)
    check(res, {
      'categories 200': (r) => r.status === 200,
      'categories < 300ms': (r) => r.timings.duration < 300,
    })
    errorRate.add(res.status !== 200)
    apiLatency.add(res.timings.duration)
  }

  // 5. 搜索
  {
    const res = http.get(`${BASE_URL}/api/v1/search?q=test&page=1&pageSize=10`)
    check(res, {
      'search responds': (r) => r.status === 200 || r.status === 503, // MeiliSearch 可能未启动
      'search < 1000ms': (r) => r.timings.duration < 1000,
    })
  }

  sleep(0.5)
}

export function handleSummary(data) {
  return {
    stdout: textSummary(data, { indent: ' ', enableColors: true }),
    'tests/load/results.json': JSON.stringify(data, null, 2),
  }
}

function textSummary(data, opts) {
  // k6 内置的 textSummary 通过 import 'https://jslib.k6.io/k6-summary/0.0.1/index.js' 获取
  // 这里提供简要版本
  const lines = []
  lines.push('\n=== k6 负载测试结果 ===\n')
  for (const [name, metric] of Object.entries(data.metrics || {})) {
    if (metric.values) {
      const v = metric.values
      if (v.avg !== undefined) {
        lines.push(`  ${name}: avg=${v.avg.toFixed(2)} p95=${v['p(95)']?.toFixed(2) || 'N/A'} max=${v.max?.toFixed(2) || 'N/A'}`)
      }
    }
  }
  lines.push('')
  return lines.join('\n')
}
