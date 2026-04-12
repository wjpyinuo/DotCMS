# 项目结构

```
dotcms/
├── apps/
│   ├── api/         # Hono API 后端 (port 3000)
│   │   ├── src/
│   │   │   ├── routes/      # 路由定义（自动 CRUD 生成）
│   │   │   ├── middleware/   # 认证、租户、审计中间件
│   │   │   ├── services/    # 业务服务层
│   │   │   └── index.ts     # 入口 + 中间件栈
│   │   └── tests/
│   ├── web/         # Nuxt 前台 (port 3001)
│   └── admin/       # Vue 3 后台 (port 5173)
│       └── src/
│           ├── views/       # 页面组件
│           ├── components/  # UI 组件
│           ├── stores/      # Pinia 状态管理
│           └── router/      # 权限路由
├── packages/
│   ├── shared/      # 共享类型 + Zod Schema + 插件类型
│   ├── db/          # Prisma Schema + Client
│   └── cli/         # CLI 工具
├── plugins/         # 插件系统（VM 沙箱 + 热重载）
│   ├── ai-content/           # AI 内容助手
│   ├── activity-logger/      # 操作日志增强
│   ├── article-views-ranking/# 热门文章排行
│   ├── baidu-push/           # 百度推送
│   ├── content-watermark/    # 图片水印
│   ├── ip-block/             # IP 黑名单
│   ├── seo-sitemap/          # SEO Sitemap
│   └── welcome-email/        # 欢迎邮件
├── docs-site/       # VitePress 文档站
├── k8s/             # Kubernetes 部署配置
├── monitoring/      # Grafana Dashboard + 告警规则
├── nginx/           # Nginx TLS 反向代理
├── docker-compose.yml
└── turbo.json
```

## 核心包依赖关系

```
apps/api ──→ packages/db (Prisma)
apps/api ──→ packages/shared (类型)
apps/admin ──→ @dotcms/shared (类型)
apps/web ──→ packages/shared (类型)
plugins/* ──→ @dotcms/shared/plugin-types (插件接口)
```
