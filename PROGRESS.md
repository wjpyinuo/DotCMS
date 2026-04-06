# Qidot CMS - 开发进度

## v2.0.0 - 全局重构 ✅

### 架构重构
- [x] 统一错误类 `AppError`（工厂方法 + 业务错误码）
- [x] 统一响应格式 `response.js`（success / paginate / listResponse）
- [x] 统一配置管理 `config.js`（缓存 + 分组 + 环境变量覆盖）
- [x] 统一日志模块 `logger.js`（控制台 + 文件，生产自动分片）

### 安全重构
- [x] 安全中间件集合 `security.js`（CSP / CORS / CSRF / RateLimit）
- [x] CSP 生产环境禁止 `unsafe-eval`
- [x] HSTS 启用（maxAge=1年）
- [x] CORS 生产环境必须显式配置
- [x] CSRF 双重校验（Origin + Referer）
- [x] 敏感接口独立限流（15次/15分钟）
- [x] 密码策略：8位 + 大小写 + 数字
- [x] 安装后锁定（防重装接管）
- [x] JWT 添加 issuer 验证

### 数据库重构
- [x] 默认数据库切换为 MySQL 8.0
- [x] 所有表迁移至 Prisma Schema（移除原生 SQL 建表）
- [x] 新增 `SocialAccount` / `SmsLog` / `Session` Prisma 模型
- [x] 所有模型添加 `@@map`（统一表名风格）
- [x] 关键字段添加 `@db.VarChar` / `@db.Text` 类型标注
- [x] 添加复合索引优化查询

### 路由重构
- [x] 清理任务从 oauth.controller 移至 system.controller
- [x] 所有管理接口添加 `requirePermission`
- [x] 路由分组：公开 → 用户 → 管理
- [x] 表单管理接口添加权限检查

### 控制器重构
- [x] user.controller：移除动态 import，统一密码策略，邮箱唯一性检查
- [x] article.controller：浏览量防刷（IP+文章 5min 去重），事务删除
- [x] system.controller：独立系统管理模块（清理 / 系统信息）

### 基础设施
- [x] Docker Compose 适配 MySQL（健康检查 + 数据卷）
- [x] Dockerfile 多阶段构建优化
- [x] 安装脚本支持 MySQL 配置引导
- [x] 种子数据使用共享 PrismaClient 单例
- [x] 更新 README / .env.example / .gitignore

## 统计

| 指标         | v1.0   | v2.0   | 变化       |
| ------------ | ------ | ------ | ---------- |
| 安全漏洞     | 7 严重 | 0      | -100%      |
| 原生 SQL     | 3 处   | 0      | -100%      |
| 未鉴权接口   | ~15    | 0      | -100%      |
| 动态 import  | 5+     | 0      | -100%      |
| Prisma 模型  | 22+3原生 | 25   | 统一管理   |
