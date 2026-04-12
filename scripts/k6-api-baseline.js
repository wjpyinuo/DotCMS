/**
 * k6 负载基线测试
 *
 * 用法: k6 run scripts/k6-api-baseline.js
 * 环境变量: BASE_URL (默认 http://localhost:3000)
 */
import http from 'k6/http'
import { check, sleep } from 'k6'
import { Rate, Trend } from 'k6/metrics'

const BASE = __ENV.BASE_URL || 'http://localhost:3000'

// 自定义指标
const errorRate = new Rate('errors')
const healthDuration = new Trend('health_duration', true)
const articlesDuration = new Trend('articles_duration', true)

export const options = {
  stages: [
    { duration: '30s', target: 10 },  // 预热：30s 内爬升到 10 VU
    { duration: '1m', target: 10 },   // 稳态：10 VU 持续 1 分钟
    { duration: '10s', target: 0 },   // 冷却
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],  // 95% 请求 < 500ms
    errors: ['rate<0.05'],             // 错误率 < 5%
    health_duration: ['p(99)<200'],    // 健康检查 < 200ms
  },
}

export default function () {
  // 1. 健康检查
  const healthRes = http.get(`${BASE}/health`)
  healthDuration.add(healthRes.timings.duration)
  check(healthRes, {
    'health 200': (r) => r.status === 200,
  })
  errorRate.add(healthRes.status !== 200)

  // 2. 文章列表
  const articlesRes = http.get(`${BASE}/api/v1/articles?page=1&pageSize=10`)
  articlesDuration.add(articlesRes.timings.duration)
  check(articlesRes, {
    'articles 200': (r) => r.status === 200,
    'articles has items': (r) => {
      try { return JSON.parse(r.body).data?.items !== undefined } catch { return false }
    },
  })
  errorRate.add(articlesRes.status !== 200)

  // 3. OpenAPI spec
  const specRes = http.get(`${BASE}/api/openapi.json`)
  check(specRes, {
    'openapi 200': (r) => r.status === 200,
  })

  // 4. CSRF token
  const csrfRes = http.get(`${BASE}/api/csrf-token`)
  check(csrfRes, {
    'csrf 200': (r) => r.status === 200,
  })

  sleep(1)
}
