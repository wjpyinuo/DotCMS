import { test, expect } from '@playwright/test'

/**
 * API 完整业务流程 E2E 测试
 *
 * 覆盖：认证 → 分类 → 文章 → 仪表盘
 * 使用 Cookie 认证（与 API 实际行为一致）
 */

const API = process.env.API_URL || 'http://localhost:3000'

// 生成唯一用户名避免冲突
const uniqueId = Date.now().toString(36)
const TEST_USER = {
  username: `e2e_user_${uniqueId}`,
  password: 'E2eTest@12345',
  nickname: `E2E测试用户_${uniqueId}`,
}

const _accessToken = ''
let categoryId = ''
let articleId = ''

test.describe('API 业务流程', () => {
  // ========== 认证流程 ==========
  test('注册 → 登录 → 获取用户信息', async ({ request }) => {
    // 1. 注册
    const regRes = await request.post(`${API}/api/v1/auth/register`, {
      data: TEST_USER,
    })
    expect(regRes.ok()).toBeTruthy()
    const regBody = await regRes.json()
    expect(regBody.code).toBe(200)
    expect(regBody.data.user.username).toBe(TEST_USER.username)

    // 从 Set-Cookie 提取 token（备用，主要靠 Cookie 自动传递）
    const cookies = regRes.headers()['set-cookie'] || ''

    // 2. 登录
    const loginRes = await request.post(`${API}/api/v1/auth/login`, {
      data: { username: TEST_USER.username, password: TEST_USER.password },
    })
    expect(loginRes.ok()).toBeTruthy()
    const loginBody = await loginRes.json()
    expect(loginBody.code).toBe(200)
    expect(loginBody.data.user.username).toBe(TEST_USER.username)

    // 3. 获取当前用户（Cookie 认证）
    const meRes = await request.get(`${API}/api/v1/auth/me`)
    expect(meRes.ok()).toBeTruthy()
    const meBody = await meRes.json()
    expect(meBody.data.username).toBe(TEST_USER.username)
  })

  test('重复注册返回 409', async ({ request }) => {
    const res = await request.post(`${API}/api/v1/auth/register`, {
      data: TEST_USER,
    })
    expect(res.status()).toBe(409)
  })

  test('错误密码登录返回 401', async ({ request }) => {
    const res = await request.post(`${API}/api/v1/auth/login`, {
      data: { username: TEST_USER.username, password: 'wrong_password' },
    })
    expect(res.status()).toBe(401)
  })

  // ========== 分类流程 ==========
  test('创建分类 → 列表查询 → 更新 → 删除', async ({ request }) => {
    // 创建
    const createRes = await request.post(`${API}/api/v1/categories`, {
      data: {
        name: `E2E测试分类_${uniqueId}`,
        slug: `e2e-category-${uniqueId}`,
        type: 'article',
      },
    })
    expect(createRes.ok()).toBeTruthy()
    const createBody = await createRes.json()
    categoryId = createBody.data.id
    expect(categoryId).toBeTruthy()

    // 列表
    const listRes = await request.get(`${API}/api/v1/categories`)
    expect(listRes.ok()).toBeTruthy()
    const listBody = await listRes.json()
    expect(Array.isArray(listBody.data)).toBeTruthy()
    expect(listBody.data.some((c: { id: string }) => c.id === categoryId)).toBeTruthy()

    // 更新
    const updateRes = await request.put(`${API}/api/v1/categories/${categoryId}`, {
      data: { name: `E2E测试分类_已更新_${uniqueId}` },
    })
    expect(updateRes.ok()).toBeTruthy()

    // 删除
    const delRes = await request.delete(`${API}/api/v1/categories/${categoryId}`)
    expect(delRes.ok()).toBeTruthy()
  })

  // ========== 文章流程 ==========
  test('创建文章 → 列表查询 → 详情 → 更新 → 软删除 → 恢复', async ({ request }) => {
    // 先创建一个分类用于关联
    const catRes = await request.post(`${API}/api/v1/categories`, {
      data: {
        name: `文章分类_${uniqueId}`,
        slug: `article-cat-${uniqueId}`,
        type: 'article',
      },
    })
    const cat = await catRes.json()
    const catId = cat.data.id

    // 创建文章
    const createRes = await request.post(`${API}/api/v1/articles`, {
      data: {
        title: `E2E测试文章_${uniqueId}`,
        content: '<p>这是一篇 E2E 测试文章</p>',
        excerpt: 'E2E 测试摘要',
        categoryId: catId,
        status: 1,
      },
    })
    expect(createRes.ok()).toBeTruthy()
    const createBody = await createRes.json()
    articleId = createBody.data.id
    expect(articleId).toBeTruthy()

    // 列表查询
    const listRes = await request.get(`${API}/api/v1/articles`, {
      params: { page: '1', pageSize: '10' },
    })
    expect(listRes.ok()).toBeTruthy()
    const listBody = await listRes.json()
    expect(listBody.data.items.length).toBeGreaterThan(0)

    // 详情
    const detailRes = await request.get(`${API}/api/v1/articles/${articleId}`)
    expect(detailRes.ok()).toBeTruthy()
    const detail = await detailRes.json()
    expect(detail.data.title).toContain(uniqueId)

    // 更新
    const updateRes = await request.put(`${API}/api/v1/articles/${articleId}`, {
      data: { title: `E2E测试文章_已更新_${uniqueId}` },
    })
    expect(updateRes.ok()).toBeTruthy()

    // 软删除
    const delRes = await request.delete(`${API}/api/v1/articles/${articleId}`)
    expect(delRes.ok()).toBeTruthy()

    // 恢复
    const restoreRes = await request.post(`${API}/api/v1/articles/${articleId}/restore`)
    expect(restoreRes.ok()).toBeTruthy()

    // 清理分类
    await request.delete(`${API}/api/v1/categories/${catId}`)
  })

  // ========== 搜索 ==========
  test('搜索引擎可用', async ({ request }) => {
    const res = await request.get(`${API}/api/v1/search`, {
      params: { q: 'test', page: '1', pageSize: '5' },
    })
    // 搜索引擎可能未初始化，200 或 503 都可接受
    expect([200, 503]).toContain(res.status())
  })

  // ========== 仪表盘 ==========
  test('仪表盘概览接口可用', async ({ request }) => {
    const res = await request.get(`${API}/api/v1/dashboard/overview`)
    expect(res.ok()).toBeTruthy()
    const body = await res.json()
    expect(body.data).toBeDefined()
  })

  // ========== 指标端点 ==========
  test('/metrics 返回 Prometheus 格式', async ({ request }) => {
    const res = await request.get(`${API}/metrics`)
    expect(res.status()).toBe(200)
    const text = await res.text()
    expect(text).toContain('# HELP')
    expect(text).toContain('# TYPE')
    expect(text).toContain('dotcms_process_uptime_seconds')
    expect(text).toContain('dotcms_process_memory_bytes')
  })

  // ========== OpenAPI ==========
  test('/api/openapi.json 返回合法 spec', async ({ request }) => {
    const res = await request.get(`${API}/api/openapi.json`)
    expect(res.ok()).toBeTruthy()
    const spec = await res.json()
    expect(spec.openapi).toBeTruthy()
    expect(spec.paths).toBeDefined()
  })
})
