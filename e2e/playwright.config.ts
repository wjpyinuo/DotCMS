import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  retries: 1,
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:3001',
    headless: true,
    viewport: { width: 1280, height: 720 },
    ignoreHTTPSErrors: true,
  },
  projects: [
    { name: 'web', testMatch: 'web/**/*.spec.ts' },
    { name: 'admin', testMatch: 'admin/**/*.spec.ts', use: { baseURL: process.env.ADMIN_URL || 'http://localhost:5173' } },
    { name: 'api', testMatch: 'api/**/*.spec.ts', use: { baseURL: process.env.API_URL || 'http://localhost:3000' } },
  ],
  webServer: undefined, // 外部启动
})
