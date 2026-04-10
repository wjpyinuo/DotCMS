import { defineConfig } from "vitest/config"
import path from "node:path"

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/index.ts", "src/utils/logger.ts"],
      thresholds: {
        lines: 40,
        branches: 30,
        functions: 35,
      },
    },
  },
  resolve: {
    alias: {
      "@dotcms/shared": path.resolve(__dirname, "../packages/shared/src"),
      "@dotcms/db": path.resolve(__dirname, "../packages/db"),
    },
  },
})

