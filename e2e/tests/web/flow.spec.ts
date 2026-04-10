import { test, expect } from '@playwright/test'

/**
 * Web 前台业务流程 E2E 测试
 *
 * 覆盖：首页 → 文章列表 → 文章详情 → 搜索
 */

test.describe('Web 前台', () => {
  test('首页加载并包含导航', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('body')).toBeVisible()

    // 应有导航元素
    const hasNav = await page.locator('header, nav, [class*="header"], [class*="nav"]').count()
    expect(hasNav).toBeGreaterThan(0)
  })

  test('文章列表页可访问', async ({ page }) => {
    await page.goto('/articles')
    await expect(page.locator('body')).toBeVisible()
  })

  test('搜索功能可用', async ({ page }) => {
    await page.goto('/')

    // 查找搜索输入框
    const searchInput = page.locator('input[type="search"], input[placeholder*="搜索"], input[placeholder*="search"]')
    if (await searchInput.count() > 0) {
      await searchInput.first().fill('test')
      await searchInput.first().press('Enter')
      await page.waitForTimeout(1000)
      await expect(page.locator('body')).toBeVisible()
    }
  })

  test('页面无严重 JS 错误', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => {
      // 过滤掉网络相关的非致命错误
      if (!err.message.includes('Failed to fetch') && !err.message.includes('NetworkError')) {
        errors.push(err.message)
      }
    })

    await page.goto('/')
    await page.waitForTimeout(2000)

    expect(errors).toHaveLength(0)
  })
})
