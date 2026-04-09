# DotCMS v4

> 企业级智能建站系统 — Hono + **Nuxt 4** + Vue 3 + Prisma

## 技术栈

| 层 | 技术 |
|---|---|
| 后端 API | **Hono** + Zod + Prisma |
| 前台展示 | **Nuxt 4** (SSR/ISR/SSG) + **Vue Router 5** + **Pinia 3** |
| 后台管理 | **Vue 3** + **Vue Router 5** + **Pinia 3** + Ant Design Vue 4 + UnoCSS |
| 数据库 | MySQL 8.4 (Prisma 6 ORM) |
| 缓存/队列 | Redis 7 |
| 包管理 | pnpm + Turborepo Monorepo |
| 类型安全 | Hono RPC Client 端到端类型 |

## v4 升级要点

- **Nuxt 3 → 4**: `future.compatibilityVersion: 4`、类型安全路由 (`typedPages`)、页面过渡动画
- **Vue Router 4 → 5**: 路由元信息类型扩展、404 捕获路由、导航守卫类型安全
- **Pinia 2 → 3**: `$patch` 函数语法、完整 TypeScript 类型定义、`isLoggedIn` getter
- 全部包版本号升级至 `4.0.0`

## 快速开始

```bash
# 安装依赖
pnpm install

# 配置环境变量
cp .env.example .env

# 初始化数据库
pnpm db:push

# 启动开发
pnpm dev          # 全部启动
pnpm --filter @dotcms/api dev    # 仅 API
pnpm --filter @dotcms/web dev    # 仅前台
pnpm --filter @dotcms/admin dev  # 仅后台
```

## Docker 部署

```bash
docker compose up -d
```

## 项目结构

```
dotcms/
├── apps/
│   ├── api/         # Hono API 后端 (port 3000)
│   ├── web/         # Nuxt 4 前台 (port 3001)
│   └── admin/       # Vue 3 后台 (port 5173)
├── packages/
│   ├── shared/      # 共享类型 + Zod Schema
│   └── db/          # Prisma Schema + Client
├── plugins/         # 插件系统
├── docker-compose.yml
└── turbo.json
```

## License

MIT
