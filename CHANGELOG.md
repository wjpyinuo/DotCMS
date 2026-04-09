# Changelog

All notable changes to DotCMS will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/zh-CN/1.0.0/).

## [4.0.6] - 2026-04-09

### Fixed
- Admin Dockerfile with multi-stage build
- Nginx config for admin SPA routing

## [4.0.5] - 2026-04-09

### Fixed
- Missing `ws` dependency for WebSocket support

## [4.0.4] - 2026-04-09

### Fixed
- User.email @unique constraint + OAuthAccount relation

## [4.0.3] - 2026-04-09

### Added
- View count sync service (Redis buffer → DB)
- TTL for Redis view buffer key

### Fixed
- View sync timer registration in jobs
- Start view sync in bootstrap

## [4.0.2] - 2026-04-09

### Fixed
- CSRF token interceptor in admin API client

## [4.0.1] - 2026-04-09

### Added
- Missing permissions.ts — menu config + filter

## [4.0.0] - 2026-04-05

### Added
- **Architecture**: Turborepo monorepo with pnpm
- **API**: Hono backend with Zod validation, Prisma ORM
- **Admin**: Vue 3 + Ant Design Vue 4 + UnoCSS
- **Web**: Nuxt 4 SSR with typed pages
- **Security**: JWT dual-channel (header + httpOnly cookie), CSRF Double Submit Cookie, XSS detection, rate limiting
- **Features**: Articles, Categories, Tags, Pages, Media, Comments, Members, SEO, Forms, Lottery, AI Customer Service, Plugins
- **Infrastructure**: Docker Compose with MySQL 8.4, Redis 7, daily DB backup
- **CI/CD**: GitHub Actions (lint → test → build)
- **Graceful shutdown**: HTTP → Queue → Prisma → Redis cleanup
- **Soft delete**: Articles use deletedAt instead of physical delete
- **View count buffering**: Redis counter for hot articles

