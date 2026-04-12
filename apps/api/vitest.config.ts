import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/index.ts', 'src/utils/logger.ts'],
      thresholds: {
        lines: 50,
        branches: 50,
        functions: 50,
        // 逐步提升：当前实际覆盖率约 50%，先设合理基线再逐步提高
        // 目标：每季度提升 10%，最终达到 80%
      },
    },
    deps: {
      inline: [/@dotcms\//],
    },
  },
  resolve: {
    alias: {
      '@dotcms/shared': path.resolve(__dirname, '../../packages/shared/src'),
      '@dotcms/db': path.resolve(__dirname, '../../packages/db/index.ts'),
      '@prisma/client': path.resolve(__dirname, '../../packages/db/prisma/generated/client/client.ts'),
    },
  },
})
