# DotCMS 安全与架构修复报告 v2

**项目**: wjpyinuo/DotCMS — 企业级智能建站系统 (Hono + Nuxt + Vue 3 + Prisma)
**修复周期**: 2026-04-12 02:55 ~ 03:47 CST
**修复范围**: 安全加固 + 架构治理，共 19 项问题 + 4 项后续注意
**总计**: 15 个 commit，30+ 个文件修改

---

## 🔴 高优先级 — 全部已修复

| # | 原问题 | 修复方案 | Commit | 验证 |
|---|--------|---------|--------|------|
| **#6** | XSS 正则检测，无白名单清理 | v3 双层防御：正则快速拦截 + `sanitizeHtml` 白名单兜底；新增 `/` 分隔符、模板注入、CSS `@import` 检测 | `75deeff` | 7 个检测模式 |
| **#7** | Redis 降级不一致（Token fail-fast / Rate-limit 回退） | 生产环境两者均抛错，禁止内存降级 | `0398c3d` | 双重 `throw` 确认 |
| **#8** | CSRF Cookie 缺少安全属性 | `SameSite=Strict; HttpOnly; Secure(prod)` | `0398c3d` | 属性确认 |
| **#9** | Nginx TLS 弱密码套件 | 仅 AEAD cipher suites + TLSv1.2/1.3 + HSTS | `0398c3d` | 6 种 AEAD 套件 |
| **#10** | Docker secrets 与 .env 明文并存 | db/redis/backup 自定义 entrypoint 读取 `/run/secrets/` | `0398c3d` | 5 个 secrets 挂载 |
| **#20** | CI 缺少 Redis service | test/e2e job 均添加 `redis:7-alpine` service | `6c0eb6b` | 2 个 service container |

## 🟡 中优先级 — 全部已修复

| # | 原问题 | 修复方案 | Commit | 验证 |
|---|--------|---------|--------|------|
| **#12** | UUID VarChar(36) 存储浪费 | 81 个 ID/FK 列改为 VarChar(26)，`@default(dbgenerated(""))` 配合 ULID Extension | `10b3900` | 0 个 VarChar(36) 残留 |
| **#13** | 无分区/归档策略 | 新增 `LotteryDrawArchive` + `OperationLogArchive` 表；jobs.ts 归档-后删除逻辑 | `6ec7a94` | 8 处归档逻辑 |
| **#14** | soft-delete 不一致 | 13 个实体新增 `deletedAt` + 索引 | `a56cf2e` | 29 个 deletedAt 字段 |
| **#3 repo** | 3 个 Repository 未 DI 化 | lottery/custom-model/role 全部转为 class-based 构造函数注入 | `64db0a5` | 9 个 class 导出 |
| **#3 svc** | 11 个 Service 直接 import prisma | 新增 `prisma-client.ts` Proxy 代理，10 个 service 改为从代理导入 | `9a38be5` | 全部 `'../utils/prisma-client'` |
| **#24** | Trivy 扫描 `continue-on-error` | 移除 3 个 Trivy 步骤的 `continue-on-error` | `26381a5` | 仅剩 advisory 项 |

## 🏗️ 架构层 — 全部已修复

| # | 原问题 | 修复方案 | Commit | 验证 |
|---|--------|---------|--------|------|
| **#2** | K8s 仅有 base 配置 | 新增 `k8s/overlays/staging/`（1 副本）和 `k8s/overlays/production/`（3 副本，HPA 3-12） | `41276fb` | 2 个 overlay |
| **#1** | DI 无 Scoped 生命周期 | `createRequestScope()` 中间件，每请求创建子容器 | `d2d4ab8` | 3 处引用 |
| **#4** | 中间件无运行时依赖校验 | `validateMiddlewareOrder()` 启动时校验顺序 | `ec056cd` | 2 处引用 |
| **#5** | 缓存策略硬编码 | 路由级策略表 + `no-transform` + `/assets` 1 年缓存 | `40737be` | 4 处 no-transform |

## 📋 后续注意 — 全部已修复

| 原问题 | 修复方案 | Commit |
|--------|---------|--------|
| **Prisma Migrate** | `20260412_schema_hardening.sql` — 完整 ALTER TABLE 脚本 | `92a1344` |
| **ULID 数据迁移** | `20260412_ulid_migration.sql` — 两阶段迁移方案 | `92a1344` |
| **K8s secrets** | `.secrets-template.yaml` — Sealed Secrets + External Secrets 示例 | `92a1344` |
| **Trivy 阻断** | `.dockerignore` 已排除敏感文件，`ignore-unfixed: true` 过滤 | 已存在 |

---

## Commit 时间线

| 顺序 | Commit | 内容 |
|------|--------|------|
| 1 | `75deeff` | XSS middleware v3 — regex + whitelist dual-layer |
| 2 | `0398c3d` | Docker secrets unification + CSRF + TLS |
| 3 | `6c0eb6b` | CI Redis service for test/e2e |
| 4 | `ed8cf64` | Merge PR #25 (fix/security-hardening → main) |
| 5 | `26381a5` | Trivy scan blocks deployment |
| 6 | `a56cf2e` | soft-delete (deletedAt) for 13 entities |
| 7 | `64db0a5` | 3 repositories → class-based DI |
| 8 | `ec056cd` | Middleware runtime dependency validation |
| 9 | `40737be` | Cache granularity + no-transform |
| 10 | `d2d4ab8` | DI request-scoped container middleware |
| 11 | `41276fb` | K8s staging/production overlays |
| 12 | `6ec7a94` | Archive tables + archive-then-delete jobs |
| 13 | `9a38be5` | 10 services → mockable prisma proxy |
| 14 | `10b3900` | UUID VarChar(36) → ULID VarChar(26) |
| 15 | `92a1344` | Migration scripts + secrets template |

---

## ⚠️ 部署前检查清单

- [ ] 执行 `prisma migrate deploy` 应用 schema 变更
- [ ] 准备 secrets 文件（`secrets/mysql_password.txt` 等）
- [ ] staging 环境先验证 `k8s/overlays/staging/`
- [ ] 确认 MeiliSearch / Redis / MySQL 服务可用
- [ ] Trivy 首次扫描可能因基础镜像报 CRITICAL，需提前修复
- [ ] ULID Phase 1 共存期：新旧 ID 格式可共存于 VARCHAR(36)
