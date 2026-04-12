import js from '@eslint/js'
import tsPlugin from '@typescript-eslint/eslint-plugin'
import tsParser from '@typescript-eslint/parser'

export default [
  js.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 2022,
        sourceType: 'module',
      },
      globals: {
        // Node.js globals
        process: 'readonly',
        Buffer: 'readonly',
        console: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        setImmediate: 'readonly',
        clearImmediate: 'readonly',
        fetch: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        TextEncoder: 'readonly',
        TextDecoder: 'readonly',
        Request: 'readonly',
        Response: 'readonly',
        Headers: 'readonly',
        crypto: 'readonly',
        btoa: 'readonly',
        atob: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly',
        global: 'readonly',
        module: 'readonly',
        require: 'readonly',
        // Browser globals (for web/admin)
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        localStorage: 'readonly',
        sessionStorage: 'readonly',
        HTMLElement: 'readonly',
        Element: 'readonly',
        Event: 'readonly',
        MouseEvent: 'readonly',
        KeyboardEvent: 'readonly',
        FormData: 'readonly',
        Blob: 'readonly',
        File: 'readonly',
        FileReader: 'readonly',
        AbortController: 'readonly',
        IntersectionObserver: 'readonly',
        MutationObserver: 'readonly',
        ResizeObserver: 'readonly',
        queueMicrotask: 'readonly',
        performance: 'readonly',
      },
    },
    plugins: {
      '@typescript-eslint': tsPlugin,
    },
    rules: {
      ...tsPlugin.configs.recommended.rules,
      // 实用规则
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'off', // 渐进迁移，暂不强制
      '@typescript-eslint/no-non-null-assertion': 'warn',
      'no-console': 'off',
      'prefer-const': 'error',
      'no-var': 'error',
      eqeqeq: ['error', 'always'],
      // DI 约束：Service/Route 层禁止直调 prisma，必须通过 Repository
      'no-restricted-imports': ['error', {
        paths: [
          {
            name: '@dotcms/db',
            importNames: ['prisma'],
            message: '禁止在 Service/Route 层直调 prisma。请通过 Repository 层访问数据库。',
          },
        ],
        patterns: [{
          group: ['**/services/domain/*.ts'],
          importNames: ['prisma'],
          message: 'Service 层禁止直调 prisma。',
        }],
      }],
    },
  },
  // 允许以下目录直调 prisma（Repository 层 + 工具层）
  {
    files: [
      'apps/api/src/repositories/*.ts',
      'apps/api/src/routes/install.ts',
      'apps/api/src/routes/system/site.ts',
      'apps/api/src/services/multi-site.ts',
      'apps/api/src/services/feature-flags.ts',
      'apps/api/src/services/search.ts',
      'apps/api/src/middleware/tenant.ts',
      'apps/api/src/middleware/auth.ts',
      'apps/api/src/middleware/audit.ts',
      'apps/api/src/middleware/log.ts',
      'apps/api/src/services/import.ts',
      'apps/api/src/services/jobs.ts',
      'apps/api/src/services/views-sync.ts',
      'apps/api/src/services/scheduled-publish.ts',
      'apps/api/src/services/websocket.ts',
      'apps/api/src/services/template.ts',
      'apps/api/src/services/auto-translate.ts',
      'apps/api/src/services/rss.ts',
      'apps/api/src/services/workflow.ts',
      'apps/api/src/services/two-factor.ts',
      'apps/api/src/services/plugin-registry.ts',
      'apps/api/src/services/events.ts',
      'apps/api/src/services/cache.ts',
      'apps/api/src/routes/auth/oauth.ts',
      'apps/api/src/graphql/**/*.ts',
    ],
    rules: {
      'no-restricted-imports': 'off',
    },
  },
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/.nuxt/**',
      '**/.output/**',
      '**/coverage/**',
    ],
  },
]
