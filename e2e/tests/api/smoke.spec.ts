import { test, expect } from '@playwright/test'

test.describe('API 健康检查', () => {
  test('/health 返回 200', async ({ request }) => {
    const res = await request.get('/health')
    expect(res.status()).toBe(200)
    const body = await res.json()
    expect(body).toHaveProperty('status')
  })

  test('/metrics 返回 Prometheus 格式', async ({ request }) => {
    const res = await request.get('/metrics')
    expect(res.status()).toBe(200)
    const text = await res.text()
    expect(text).toContain('# HELP')
    expect(text).toContain('# TYPE')
    expect(text).toContain('dotcms_')
  })

  test('未认证访问受保护接口返回 401', async ({ request }) => {
    const res = await request.get('/api/v1/articles')
    // 公开文章列表可能不需要认证，改测需要认证的接口
    const res2 = await request.get('/api/v1/users')
    expect(res2.status()).toBe(401)
  })
})
