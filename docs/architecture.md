# 架构设计

## 整体架构

Qidot 采用 **分层架构 (Layered Architecture)**，从外到内分为六层：

```
请求 → 安全基座 → 请求解析 → 业务中间件 → 路由 → 控制器 → 服务 → 数据层
                                                                  ↓
响应 ← 错误处理 ← 模板/JSON ← 控制器 ← 服务 ←──────────────────────────
```

## 分层详解

### 第一层：安全基座

最先挂载的中间件，所有请求必须经过：

```
securityHeaders()  →  CSP / HSTS / X-Frame-Options / Referrer-Policy
corsPolicy()       →  跨域策略（生产环境必须配置 CORS_ORIGIN）
```

**设计决策**：安全中间件必须最先挂载，确保即使后续路由出错，安全头也会被设置。

### 第二层：请求解析

```
compression()      →  Gzip 压缩
express.json()     →  JSON 解析（限制 1MB）
cookieParser()     →  Cookie 解析
morgan()           →  请求日志
```

### 第三层：业务中间件

```
i18nMiddleware     →  国际化语言检测
httpCache()        →  HTTP 缓存头
static files       →  静态资源服务
apiRateLimiter()   →  API 限流（15min/200次）
csrfProtection()   →  CSRF 双重校验
```

### 第四层：模板引擎

Nunjucks 模板引擎，支持：
- 自定义过滤器（date, truncate）
- 自动 HTML 转义（防 XSS）
- 生产环境缓存 / 开发环境实时编译

### 第五层：安装检查 + 域名守卫

```
checkInstallation()  →  未安装则重定向到 /install
domainGuard()        →  域名不在白名单则 403
```

### 第六层：SEO 重定向

匹配数据库中的重定向规则，支持 301/302。

## 核心子系统

### 事件总线 (EventBus)

模块间解耦通信的核心机制：

```
事件源                    事件消费者
─────────                ─────────────
用户注册   ──USER──→      发送欢迎消息
文章删除   ──ARTICLE──→   清除缓存 + Sitemap
配置更新   ──CONFIG──→    清除配置缓存
```

**自定义事件监听**：

```javascript
import { eventBus, Events } from './core/events.js';

eventBus.on(Events.USER_REGISTERED, async ({ user }) => {
  // 你的业务逻辑
});
```

### 任务队列 (Job Queue)

异步任务处理：

```javascript
import { queue } from './core/queue/index.js';

queue.add('send-email', { to: 'user@example.com', template: 'welcome' });
```

### 插件系统 (Plugin System)

生命周期钩子 + Webhook 双重扩展机制：

```
注册钩子 → hook('article.create', 'my-plugin', handler)
触发事件 → trigger('article.create', data, context)
外部通知 → triggerWebhook('article.create', payload)
```

### 缓存系统

```
┌──────────┐
│ node-cache │ ← 内存缓存（TTL 可控）
├──────────┤
│ HTTP Cache │ ← 响应头 Cache-Control
├──────────┤
│ Prisma     │ ← 数据库连接池
└──────────┘
```

### WebSocket

基于 `ws` 的实时通信，用于客服系统：

```
客户端 ←──ws──→ WebSocketServer ←──→ 客服控制器 ←──→ AI 服务
```

## 数据流示例：用户登录

```
POST /api/auth/login
  ↓
securityHeaders()     → 设置安全响应头
apiRateLimiter()      → 检查频率（15次/15min）
csrfProtection()      → 校验 Origin
  ↓
validate()            → express-validator 校验参数
  ↓
user.login()          → 控制器
  ↓
prisma.user.findUnique() → 数据库查询
bcrypt.compare()      → 密码验证
jwt.sign()            → 生成 Token
  ↓
响应 { token, user }  → 返回客户端
```

## 数据流示例：文章创建（含插件）

```
POST /api/articles
  ↓
authGuard             → JWT 验证
requirePermission()   → 权限检查 (article:create)
validate()            → 参数校验
  ↓
article.create()      → 控制器
  ↓
trigger('article.create', data)  → 插件钩子（可修改数据）
  ↓
prisma.article.create()          → 写入数据库
triggerWebhook('article.create') → 触发 Webhook
  ↓
cache.delete('sitemap')          → 清除缓存
  ↓
响应 { article }
```

## 目录结构对应

```
src/
├── app.js                  → 启动入口 + 中间件链注册
├── api/
│   ├── routes/index.js     → 路由注册（公开/用户/管理三层）
│   ├── controllers/        → 业务控制器（薄层，调用 service）
│   └── middleware/          → 认证/鉴权/校验/错误处理
├── core/
│   ├── events.js           → 事件总线
│   ├── queue/index.js      → 任务队列
│   ├── plugins/index.js    → 插件系统
│   ├── cache/index.js      → 缓存管理
│   ├── config.js           → 配置管理
│   ├── websocket.js        → WebSocket 服务
│   ├── installer/          → 安装向导
│   ├── security/           → 加密/域名/License
│   └── template/           → 模板渲染路由
├── services/               → 业务服务（纯逻辑，无 HTTP 上下文）
├── middleware/              → 全局中间件（安全/缓存/反作弊）
├── models/                 → 数据模型（兼容层）
├── utils/                  → 工具函数（日志/响应格式）
└── i18n/                   → 国际化
```

## 设计原则

1. **安全优先** — 安全中间件最先挂载，任何新功能必须通过安全审查
2. **职责分离** — Controller 处理 HTTP，Service 处理业务，Model 处理数据
3. **事件解耦** — 模块间通过 EventBus 通信，避免直接依赖
4. **插件扩展** — 所有业务钩子化，第三方可通过插件介入
5. **错误统一** — AppError 统一错误类，全局错误处理中间件捕获
