# Qidot WebBuilder CMS 文档中心

企业级智能建站系统完整文档。

## 📚 目录

- [快速开始](installation.md) — 安装、配置与首次运行
- [架构设计](architecture.md) — 系统架构与技术决策
- [API 参考](api-reference.md) — 完整 RESTful API 文档
- [配置参考](configuration.md) — 环境变量与系统配置
- [安全指南](security.md) — 安全特性与最佳实践
- [插件开发](plugin-development.md) — 如何编写自定义插件
- [部署指南](deployment.md) — Docker / PM2 / Nginx 部署
- [模板开发](template-development.md) — Nunjucks 模板系统
- [贡献指南](../CONTRIBUTING.md) — 如何参与项目开发

## 🔗 快速链接

| 资源 | 链接 |
|------|------|
| 默认后台 | `http://localhost:3000/admin` |
| 默认前台 | `http://localhost:3000/` |
| API 端点 | `http://localhost:3000/api/` |
| 安装向导 | `http://localhost:3000/install` |

## 📋 版本要求

| 依赖 | 最低版本 | 推荐版本 |
|------|----------|----------|
| Node.js | 18.0 | 20 LTS |
| MySQL | 8.0 | 8.0+ |
| npm | 9.0 | 10+ |

## 🏗️ 技术栈一览

```
┌─────────────────────────────────────────┐
│  前台模板 (Nunjucks)     后台 SPA (Vue 3) │
├─────────────────────────────────────────┤
│  Express 4 路由层 (RESTful API)          │
├─────────────────────────────────────────┤
│  中间件链 (安全/认证/限流/缓存/日志)       │
├─────────────────────────────────────────┤
│  服务层 (AI/邮件/短信/OAuth/会员)         │
├─────────────────────────────────────────┤
│  Prisma ORM → MySQL 8.0                 │
├─────────────────────────────────────────┤
│  事件总线 + 任务队列 + WebSocket          │
└─────────────────────────────────────────┘
```
