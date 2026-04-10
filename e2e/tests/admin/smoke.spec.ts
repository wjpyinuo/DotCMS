import { test, expect } from '@playwright/test'

test.describe('Admin 后台', () => {
  test('登录页可访问', async ({ page }) => {
    await page.goto('/login')
    await expect(page.locator('body')).toBeVisible()
    // 应有登录表单
    await expect(page.locator('input[type="text"], input[type="email"], input[placeholder*="用户"]')).toBeVisible()
  })

  test('未登录跳转登录页', async ({ page }) => {
    await page.goto('/')
    // 未登录应重定向到登录页或显示登录提示
    const url = page.url()
    const hasLoginForm = await page.locator('input[type="password"]').isVisible()
    expect(url.includes('/login') || hasLoginForm).toBeTruthy()
  })
})
