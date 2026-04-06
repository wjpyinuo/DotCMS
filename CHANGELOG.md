# 更新日志

本项目遵循 [Semantic Versioning](https://semver.org/)。

## [2.1.0] - 2026-04-06

### 修复 (P0 安全与稳定性)

#### 1. 版本号统一 (`74a2d5d`)
- package.json version: 2.0.0 → 2.1.0，与 app.ts 启动日志一致
- 新增 CHANGELOG 2.1.0 条目

#### 2. Docker 安全加固 (`f302299`)
- 添加非 root 用户 (app:app) 运行容器，防止容器逃逸提权
- 移除 scripts/ 部署脚本到生产镜像，减少攻击面
- 仅对 uploads/logs/data 目录授予写权限

#### 3. Prisma 优化 (`cb829b0`)
- 移除 `relationMode = "foreignKeys"` — 该配置仅适用于 PlanetScale
- 标准 MySQL 8.0 原生支持外键，移除后优化关联查询性能

#### 4. 内存泄漏修复 (`bc3b57c`)
- app.ts shutdown: 新增 stopCleanupScheduler()，防止进程退出时 setInterval 泄漏
- redirectCache: 新增 2000 条上限 + DB 查询 take 限制
- redirectCache: DB 失败时记录日志并延长 TTL，避免每请求重试
- permissionCache: 超 1000 条后强制淘汰到 800 条
- cleanup.ts: 新增 permission_cache 定时清理任务

#### 5. 插件系统统一 (`ecfbeec`)
- core/plugins/index.ts: loadPlugins() 支持可选 PluginContext 上下文参数
- app.ts: 删除 55 行内联 loadPlugins()，改为从 core/plugins 导入
- 消除两套并行维护的插件加载逻辑

## [2.0.0] - 2026-04-06

### 新增
- 🔒 **安全优先架构** — CSP / HSTS / Helmet 全套安全头
- 📝 **内容管理** — 文章 / 页面 / 分类 / 标签 / 自定义内容模型
- 🛍️ **产品系统** — 多级分类 / SKU / 属性筛选 / 询价
- 👤 **会员系统** — 注册登录 / 等级积分 / 签到 / 收藏 / 站内消息
- 🎨 **模板系统** — Nunjucks 模板引擎 / 行业模板热切换
- 🔌 **插件系统** — 生命周期钩子 + Webhook
- 🤖 **AI 客服** — 集成小米 MiMo / 通义千问 / DeepSeek
- 🎰 **抽奖系统** — 概率控制 + 反作弊 + 奖品管理
- 🌐 **SEO 优化** — Sitemap / 重定向 / 结构化数据
- 📱 **Vue 3 后台** — Element Plus + Pinia + Vite
- 🔐 **AES-256 加密** — 敏感字段加密存储
- 🏷️ **许可证系统** — HMAC-SHA256 域名绑定
- 🐳 **Docker 部署** — docker-compose 一键启动
- 📊 **操作日志** — 管理操作审计追踪
- 🌍 **i18n** — 多语言支持
- ⚡ **WebSocket** — 实时客服通信
- 🔄 **事件总线** — 模块间解耦通信
- 📋 **任务队列** — 异步任务处理
- 🛡️ **反作弊** — 抽奖等接口专用防护
- 📦 **数据导入导出** — 文章/分类/用户批量操作
- 🔑 **OAuth** — 第三方登录支持
- 📧 **邮件服务** — SMTP 邮件发送
- 📱 **短信服务** — 验证码发送与验证

### 安全
- bcrypt cost=12 密码哈希
- JWT Token 认证
- CSRF Origin + Referer 双重校验
- API 限流（全局 + 敏感接口分级）
- 安装锁定机制
- 域名白名单
- CSP 严格模式（生产环境禁止 inline/eval）

## [1.0.0] - 2025-12-01

### 新增
- 基础文章管理
- 简单用户系统
- 基础模板渲染
