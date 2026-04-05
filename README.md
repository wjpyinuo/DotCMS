# 🏗️ 奇点全站 WebBuilder CMS

企业级智能建站系统 — 一套后端，多模板切换

## 特性

- 🔧 **安装向导** — 一键安装，零门槛部署
- 📝 **内容管理** — 文章/页面/分类/标签/自定义模型
- 🛍️ **产品系统** — 多级分类/SKU/属性筛选/询价
- 👤 **会员系统** — 注册登录/会员中心/等级积分
- 🎨 **模板系统** — 行业模板热切换，自适应
- 🔒 **安全模块** — AES 加密/域名绑定/License
- 📊 **可视化后台** — Vue 3 + Element Plus
- 🔌 **插件扩展** — 生命周期钩子/Webhook/API
- 🌐 **SEO 优化** — Sitemap/重定向/结构化数据
- 📱 **全端自适应** — 移动优先设计

## 技术栈

| 层 | 技术 |
|---|---|
| 后端 | Node.js 20+ / Express 4 |
| 数据库 | SQLite (默认) / MySQL / PostgreSQL |
| ORM | Prisma |
| 后台 | Vue 3 / Vite / Element Plus / Pinia |
| 模板 | Nunjucks |
| 安全 | JWT / AES-256 / bcrypt / helmet |

## 快速开始

### 一键安装

```bash
git clone <repo-url> qidian-cms
cd qidian-cms
chmod +x scripts/install.sh
./scripts/install.sh
npm run dev
```

### Docker 部署

```bash
# 克隆并构建
git clone <repo-url> qidian-cms
cd qidian-cms
docker compose up -d

# 访问 http://localhost:3000
# 后台 http://localhost:3000/admin
```

### 手动安装

```bash
npm install
cp .env.example .env     # 修改配置
npx prisma generate      # 生成 Prisma Client
npx prisma db push       # 创建数据库
node src/database/seed.js # 写入初始数据
npm run dev              # 启动开发服务器
```

## 默认账号

首次运行后：
- 用户名: `admin`
- 密码: `admin123`
- **⚠️ 生产环境请立即修改密码**

## 项目结构

```
webbuilder/
├── src/
│   ├── api/
│   │   ├── controllers/    # API 控制器
│   │   ├── middleware/     # 中间件 (认证/日志/校验)
│   │   └── routes/         # 路由定义
│   ├── core/
│   │   ├── config.js       # 配置管理
│   │   ├── installer/      # 安装向导
│   │   ├── plugins/        # 插件系统
│   │   ├── security/       # 安全模块 (AES/域名)
│   │   └── template/       # 模板渲染路由
│   ├── database/
│   │   ├── prisma/         # 数据库模型
│   │   └── seed.js         # 种子数据
│   ├── services/           # 业务服务
│   ├── utils/              # 工具函数
│   └── app.js              # 主程序入口
├── admin/                  # Vue 3 后台管理前端
│   └── src/
│       ├── api/            # API 封装
│       ├── router/         # 路由配置
│       ├── stores/         # Pinia 状态
│       └── views/          # 15个页面视图
├── templates/              # 前台模板
│   └── default/            # 默认主题
│       ├── member/         # 会员页面
│       └── css/            # 样式
├── plugins/                # 插件目录
├── uploads/                # 上传文件
├── scripts/                # 脚本工具
├── Dockerfile
├── docker-compose.yml
└── .env.example
```

## API 接口一览 (76+)

### 认证
- `POST /api/auth/login` — 登录
- `POST /api/auth/register` — 注册
- `GET /api/auth/me` — 当前用户
- `PUT /api/auth/me` — 更新资料
- `POST /api/auth/password` — 修改密码

### 内容管理
- `/api/articles` — 文章 CRUD + 批量操作
- `/api/pages` — 页面 CRUD
- `/api/categories` — 分类树形 CRUD
- `/api/tags` — 标签 CRUD

### 产品系统
- `/api/product-attributes` — 产品属性 CRUD
- `/api/products/:id/skus` — SKU 管理

### 会员中心
- `/api/member/dashboard` — 仪表盘
- `/api/member/profile` — 个人资料
- `/api/member/favorites` — 我的收藏
- `/api/member/inquiries` — 我的询价
- `/api/member/points` — 积分记录
- `/api/member/checkin` — 每日签到
- `/api/member/messages` — 站内消息

### 其他
- `/api/media` — 媒体管理
- `/api/comments` — 评论管理
- `/api/inquiries` — 询价管理
- `/api/forms` — 表单系统
- `/api/navigations` — 导航菜单
- `/api/links` — 友情链接
- `/api/seo/redirects` — SEO 重定向
- `/api/plugins` — 插件管理
- `/api/webhooks` — Webhook 管理
- `/api/config` — 系统配置

## 后台开发

```bash
cd admin
npm install
npm run dev       # http://localhost:5173/admin/
npm run build     # 构建到 admin/dist/
```

## 插件开发

在 `plugins/` 目录创建插件目录：

```
plugins/my-plugin/
├── plugin.json   # 插件清单
└── index.js      # 插件入口
```

**plugin.json:**
```json
{
  "name": "我的插件",
  "slug": "my-plugin",
  "version": "1.0.0",
  "main": "index.js"
}
```

**index.js:**
```js
export default {
  async install({ hook, trigger, logger, prisma }) {
    hook('article.create', 'my-plugin', async (data) => {
      logger.info('文章创建:', data.title);
      return data; // 可修改数据
    });
  }
}
```

## 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| PORT | 3000 | 服务端口 |
| DATABASE_URL | file:./data/webbuilder.db | 数据库连接 |
| JWT_SECRET | (随机) | JWT 密钥 |
| JWT_EXPIRES | 7d | Token 有效期 |
| NODE_ENV | development | 运行环境 |

## License

私有项目 - 保留所有权利
