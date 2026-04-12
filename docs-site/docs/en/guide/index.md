# Introduction

DotCMS V4 is an enterprise-grade content management system built with full-stack TypeScript.

## Tech Stack

| Layer | Technology |
|---|---|
| Backend API | **Hono** + Zod + Prisma |
| Frontend | **Nuxt** (SSR/ISR/SSG) + Vue Router + Pinia |
| Admin Panel | **Vue 3** + Ant Design Vue 4 + UnoCSS |
| Database | MySQL 8.4 (Prisma ORM) |
| Cache/Queue | Redis 7 + BullMQ |
| Search | MeiliSearch |

## Why DotCMS

- **End-to-End Type Safety**: Hono RPC Client provides zero type-break between frontend and backend
- **Plugin-First**: VM sandboxed plugin system with hot-reloadable event hooks
- **Multi-Tenant Ready**: Prisma extensions auto-inject tenant/site isolation
- **Flexible Deployment**: Docker Compose for quick start, Helm Chart for Kubernetes clusters
