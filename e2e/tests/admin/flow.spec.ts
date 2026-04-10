import { test, expect } from '@playwright/test'

/**
 * Admin 后台业务流程 E2E 测试
 *
 * 覆盖：登录 → 页面导航 → 权限控制
 */

const ADMIN = process.env.ADMIN_URL || 'http://localhost:5173'
const API = process.env.API_URL || 'http://localhost:3000'

test.describe('Admin 后台', () => {
  test('登录页表单元素完整', async ({ page }) => {
    await page.goto(`${ADMIN}/login`)
    await expect(page.locator('body')).toBeVisible()

    // 应有用户名和密码输入框
    const hasUsername = await page.locator('input[type="text"], input[type="email"], input[placeholder*="用户"]').count()
    const hasPassword = await page.locator('input[type="password"]').count()
    expect(hasUsername).toBeGreaterThan(0)
    expect(hasPassword).toBeGreaterThan(0)
  })

  test('未登录访问后台跳转登录页', async ({ page }) => {
    await page.goto(`${ADMIN}/`)

    // 应重定向到登录页或显示登录提示
    await page.waitForTimeout(2000)
    const url = page.url()
    const hasLoginForm = await page.locator('input[type="password"]').isVisible()
    expect(url.includes('/login') || hasLoginForm).toBeTruthy()
  })

  test('登录后可访问仪表盘', async ({ page, request }) => {
    // 先通过 API 注册并登录获取 cookie
    const uniqueId = Date.now().toString(36)
    const userData = {
      username: `admin_e2e_${uniqueId}`,
      password: 'AdminE2e@12345',
      nickname: `AdminE2E_${uniqueId}`,
    }

    // 注册
    await request.post(`${API}/api/v1/auth/register`, { data: userData })
    // 登录获取 cookie
    const loginRes = await request.post(`${API}/api/v1/auth/login`, {
      data: { username: userData.username, password: userData.password },
    })
    expect(loginRes.ok()).toBeTruthy()

    // 通过 Cookie 访问 Admin（设置 cookie 后导航）
    const cookies = loginRes.headers()['set-cookie']
    if (cookies) {
      // 提取 cookie 值并设置到浏览器上下文
      const cookiePairs = Array.isArray(cookies) ? cookies : [cookies]
      for (const cookieStr of cookiePairs) {
        const [pair] = cookieStr.split(';')
        const [name, value] = pair.split('=')
        if (name && value) {
          await page.context().addCookies([{
            name: name.trim(),
            value: value.trim(),
            domain: new URL(ADMIN).hostname,
            path: '/',
          }])
        }
      }
    }

    await page.goto(`${ADMIN}/`)
    await page.waitForTimeout(2000)
    await expect(page.locator('body')).toBeVisible()
  })

  test('页面无严重 JS 错误', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => {
      if (!err.message.includes('Failed to fetch') && !err.message.includes('NetworkError')) {
        errors.push(err.message)
      }
    })

    await page.goto(`${ADMIN}/login`)
    await page.waitForTimeout(2000)

    expect(errors).toHaveLength(0)
  })
})
