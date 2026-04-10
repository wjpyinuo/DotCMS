# DotCMS V3

> 企业级智能建站系统 — Hono + Nuxt + Vue 3 + Prisma

## 技术栈

| 层 | 技术 |
|---|---|
| 后端 API | **Hono** + Zod + Prisma |
| 前台展示 | **Nuxt** (SSR/ISR/SSG) + **Vue Router** + **Pinia** |
| 后台管理 | **Vue 3** + **Vue Router** + **Pinia** + Ant Design Vue 4 + UnoCSS |
| 数据库 | MySQL 8.4 (Prisma ORM) |
| 缓存/队列 | Redis 7 + BullMQ |
| 搜索 | MeiliSearch |
| 包管理 | pnpm + Turborepo Monorepo |
| 类型安全 | Hono RPC Client 端到端类型 |

## 快速开始

```bash
# 一键初始化（生成密钥 + .env + TLS 证书）
sh setup.sh

# 或手动配置
cp .env.example .env
# 编辑 .env 填入密钥...

# 安装依赖
pnpm install

# 初始化数据库
pnpm db:push

# 启动开发
pnpm dev
```

## Docker 部署

```bash
sh setup.sh
docker compose up -d
```

## 项目结构

```
dotcms/
├── apps/
│   ├── api/         # Hono API 后端 (port 3000)
│   ├── web/         # Nuxt 前台 (port 3001)
│   └── admin/       # Vue 3 后台 (port 5173)
├── packages/
│   ├── shared/      # 共享类型 + Zod Schema
│   └── db/          # Prisma Schema + Client
├── plugins/         # 插件系统（VM 沙箱 + 热重载）
├── k8s/             # Kubernetes 部署配置
├── monitoring/      # Grafana Dashboard + 告警规则
├── nginx/           # Nginx TLS 反向代理
├── docker-compose.yml
└── turbo.json
```

## License

MIT
