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
        lines: 70,
        branches: 70,
        functions: 70,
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
