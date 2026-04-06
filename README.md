# Qidot WebBuilder CMS

企业级智能建站系统 — 统一架构 · 安全优先 · MySQL 原生支持

## 特性

- 🔒 **安全优先** — 严格 CSP / HSTS / CSRF 双重验证 / 密码强度策略 / 安装锁定
- 📝 **内容管理** — 文章 / 页面 / 分类 / 标签 / 自定义模型
- 🛍️ **产品系统** — 多级分类 / SKU / 属性筛选 / 询价
- 👤 **会员系统** — 注册登录 / 等级积分 / 签到 / 收藏 / 站内消息
- 🎨 **模板系统** — Nunjucks 模板引擎 / 行业模板热切换
- 🔌 **插件扩展** — 生命周期钩子 / Webhook
- 🌐 **SEO 优化** — Sitemap / 重定向 / 结构化数据
- 📱 **全端自适应** — 移动优先设计

## 技术栈

| 层       | 技术                                 |
| -------- | ------------------------------------ |
| 后端     | Node.js 18+ / Express 4              |
| 数据库   | MySQL 8.0（默认）/ SQLite（开发）    |
| ORM      | Prisma                               |
| 后台     | Vue 3 / Vite / Element Plus / Pinia  |
| 模板     | Nunjucks                             |
| 安全     | JWT / AES-256 / bcrypt / helmet      |

## 快速开始

### Docker 部署（推荐）

```bash
docker compose up -d
# 访问 http://localhost:3000
# 首次访问进入安装向导
```

### 手动安装

```bash
git clone <repo-url> qidot-cms
cd qidot-cms
chmod +x scripts/install.sh
./scripts/install.sh
npm run dev
```

### 环境变量

```bash
cp .env.example .env
# 编辑 .env 配置数据库连接和密钥
```

## 默认账号

安装向导完成后设置管理员账号。
种子数据默认：`admin` / `admin123`（仅开发环境）

**⚠️ 生产环境请立即修改密码！**

## 项目结构

```
qidot-cms/
├── src/
│   ├── api/
│   │   ├── controllers/    # 业务控制器
│   │   ├── middleware/     # 认证 / 鉴权 / 校验
│   │   └── routes/         # API 路由（公开 + 管理）
│   ├── core/
│   │   ├── app-error.js    # 统一错误类
│   │   ├── config.js       # 配置管理（缓存 + 分组）
│   │   ├── installer/      # 安装向导（锁定机制）
│   │   ├── plugins/        # 插件系统
│   │   ├── security/       # 加密 / 域名绑定
│   │   └── template/       # 模板渲染路由
│   ├── database/
│   │   ├── prisma/         # Prisma 模型（MySQL）
│   │   └── seed.js         # 种子数据
│   ├── middleware/
│   │   ├── security.js     # 安全中间件集合
│   │   ├── cache.js        # 缓存
│   │   └── antiCheat.js    # 反作弊
│   ├── services/           # 业务服务（AI / 邮件 / 短信）
│   ├── utils/              # 工具（日志 / 响应格式）
│   └── app.js              # 主入口
├── admin/                  # Vue 3 后台管理前端
├── templates/              # 前台模板
├── scripts/                # 部署脚本
├── Dockerfile
├── docker-compose.yml
└── .env.example
```

## API 接口

### 认证
- `POST /api/auth/login` — 登录
- `POST /api/auth/register` — 注册
- `GET /api/auth/me` — 当前用户

### 内容
- `/api/articles` — 文章 CRUD + 批量操作
- `/api/pages` — 页面 CRUD
- `/api/categories` — 分类树形 CRUD
- `/api/tags` — 标签 CRUD

### 产品
- `/api/product-attributes` — 产品属性
- `/api/products/:id/skus` — SKU 管理

### 会员
- `/api/member/dashboard` — 仪表盘
- `/api/member/favorites` — 收藏
- `/api/member/points` — 积分

### 系统
- `/api/config` — 系统配置
- `/api/system/cleanup/*` — 清理任务
- `/api/logs` — 操作日志

## 📚 文档

| 文档 | 说明 |
|------|------|
| [架构设计](docs/architecture.md) | 系统架构与技术决策 |
| [安装指南](docs/installation.md) | Docker / 手动安装 |
| [API 参考](docs/api-reference.md) | 完整 RESTful API 文档 |
| [配置参考](docs/configuration.md) | 环境变量与系统配置 |
| [安全指南](docs/security.md) | 安全特性与最佳实践 |
| [插件开发](docs/plugin-development.md) | 如何编写自定义插件 |
| [部署指南](docs/deployment.md) | Docker / PM2 / Nginx |
| [模板开发](docs/template-development.md) | Nunjucks 模板系统 |

## 🔌 示例插件

| 插件 | 说明 |
|------|------|
| `seo-sitemap` | 文章变更时自动生成 Sitemap.xml |
| `welcome-email` | 用户注册时发送欢迎邮件 |
| `activity-logger` | 记录所有管理操作到独立日志 |
| `content-watermark` | 上传图片时自动添加水印 |

## 🧪 测试

```bash
# 运行所有测试
npm test

# 监听模式
npm run test:watch

# 覆盖率报告
npm run test:coverage
```

## 📋 贡献

欢迎贡献！请阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 了解详情。

请遵守 [行为准则](CODE_OF_CONDUCT.md)。

## 📝 更新日志

查看 [CHANGELOG.md](CHANGELOG.md) 了解版本历史。

## License

MIT License — 详见 [LICENSE](LICENSE)
