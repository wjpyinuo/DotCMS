# 简介

DotCMS V3 是一个企业级智能建站系统，基于全栈 TypeScript 构建。

## 技术栈

| 层 | 技术 |
|---|---|
| 后端 API | **Hono** + Zod + Prisma |
| 前台展示 | **Nuxt** (SSR/ISR/SSG) + Vue Router + Pinia |
| 后台管理 | **Vue 3** + Ant Design Vue 4 + UnoCSS |
| 数据库 | MySQL 8.4 (Prisma ORM) |
| 缓存/队列 | Redis 7 + BullMQ |
| 搜索 | MeiliSearch |

## 为什么选择 DotCMS

- **全栈类型安全**：Hono RPC Client 实现端到端类型推导，前后端零类型断裂
- **插件优先**：VM 沙箱隔离的插件系统，功能可热插拔
- **多租户就绪**：Prisma 扩展自动注入租户/站点隔离，无需业务代码侵入
- **部署灵活**：Docker Compose 一键启动，Helm Chart 支持 Kubernetes 集群部署
