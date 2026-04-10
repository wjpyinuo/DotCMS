import { test, expect } from '@playwright/test'

test.describe('Web 前台', () => {
  test('首页加载正常', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/DotCMS|首页/)
    await expect(page.locator('body')).toBeVisible()
  })

  test('文章列表页可访问', async ({ page }) => {
    await page.goto('/articles')
    await expect(page.locator('body')).toBeVisible()
  })

  test('搜索页可访问', async ({ page }) => {
    await page.goto('/search')
    await expect(page.locator('body')).toBeVisible()
  })
})
