# DotCMS v4 — 修复日志

> 2026-04-10 全面审计后逐块修复

## 修复总览

| # | 类别 | 文件 | 问题 | 修复 | Commit |
|---|------|------|------|------|--------|
| 1 | 🔴 致命 Bug | `admin/src/api/index.ts` | CSRF 拦截器挂在未定义的 `instance` 上，运行时必崩 | 合并到 `api` 实例的统一拦截器中 | `5cbc6d4` |
| 2 | 🔴 致命 Bug | `admin/src/router/permissions.ts` | 菜单配置所有字符串/数组未加引号，TS 编译失败 | 全部值改为合法字符串字面量 | `f5882c6` |
| 3 | 🟠 缺失功能 | `admin/src/views/content/ArticleEdit.vue` | 内容编辑仅为 textarea，TipTap 依赖已装但未用 | 创建 `TiptapEditor.vue` 组件集成 | `d63e940` |
| 4 | 🔴 安全 | `api/src/middleware/auth.ts` | JWT access token 默认 7 天过长，无吊销机制 | 默认改为 15m，新增 Token 黑名单 + 用户级吊销 | `57399c4` |
| 5 | 🔴 安全 | `api/src/routes/user.ts` | 改密/禁用用户后旧 Token 仍有效 | 调用 `revokeAllUserTokens()` 即时吊销 | `e307da1` |
| 6 | 🔴 安全 | `api/src/routes/media.ts` | 上传无扩展名白名单/MIME 校验/magic bytes 校验 | 添加白名单、黑名单、magic bytes、SVG XSS 检测 | `9663a4f` |
| 7 | 🟠 安全 | `api/src/app.ts` | CSP styleSrc 含 `unsafe-inline` | 移除（API 不渲染前端 HTML） | `9663a4f` |
| 8 | 🟠 架构 | `api/src/services/cache.ts` | MemoryCache 无容量上限，内存持续增长 | LRU 淘汰 + 10000 条上限 + 定期过期清理 | `78d00b4` |
| 9 | 🟠 架构 | `api/src/middleware/auth.ts` | permCache 无边界，可能内存泄漏 | 增加 MAX 1000 条 LRU 淘汰 | `57399c4` |
| 10 | 🟡 前端 | `admin/vite.config.ts` + `main.ts` | Ant Design 全量引入 `app.use(Antd)`，首屏 bundle 巨大 | unplugin-vue-components 自动按需导入 | `3ea3801` |
| 11 | 🟡 前端 | `apps/web/package.json` | vue-router@^5.0.5 不存在（最新 5.0.4） | 改为 ^5.0.4 | `3ea3801` |
| 12 | 🟡 前端 | `admin/src/router/index.ts` | 路由守卫读 localStorage 判断权限，可被篡改绕过 | 改用 Pinia store + /api/auth/me 服务端校验 | `e15e819` |
| 13 | 🟡 前端 | `admin/src/views/Dashboard.vue` | 无 loading/error 状态，数据加载失败无反馈 | 骨架屏 + 错误结果页 + 重试按钮 | `2d168ce` |

## 详细说明

### 1. Admin API 客户端崩溃修复

**问题**：`apps/admin/src/api/index.ts` 中 CSRF 拦截器使用 `instance.interceptors`，但 `instance` 从未定义（axios 实例名为 `api`）。此外请求和响应拦截器分成两组分别挂在不同对象上。

**修复**：将 CSRF token 获取逻辑合并到 `api` 的请求拦截器中，403 CSRF 重试逻辑合并到响应拦截器中，所有拦截器统一挂在 `api` 上。

### 2. 菜单配置语法修复

**问题**：`permissions.ts` 中 `MENU_CONFIG` 数组的 key、label、path、icon 等字段均未加引号，permissions 数组写为 `[article:*, page:*]` 而非 `['article:*', 'page:*']`。TypeScript 编译必然失败。

**修复**：所有字符串值加引号，permissions 数组修正为合法字符串数组。

### 3. TipTap 编辑器集成

**问题**：`package.json` 声明了 `@tiptap/vue-3` 和 `@tiptap/starter-kit` 依赖，但 `ArticleEdit.vue` 的内容编辑区仅使用 `a-textarea`，富文本功能完全缺失。

**修复**：创建独立的 `TiptapEditor.vue` 组件，包含格式化工具栏（加粗/斜体/删除线/标题/列表/引用/代码块/分割线/撤销重做），通过 `v-model` 双向绑定。

### 4. JWT 安全加固

**问题**：Access Token 默认有效期 7 天，暴露窗口过长。无 Token 黑名单机制，用户改密/禁用后旧 Token 仍可使用。

**修复**：
- 默认有效期改为 15 分钟（`JWT_EXPIRES=15m`）
- Refresh Token 默认 7 天（`JWT_REFRESH_EXPIRES=7d`）
- 每个 JWT 包含 `jti`（UUID）用于黑名单追踪
- Redis-backed Token 黑名单（内存降级，10000 条 LRU）
- 用户级吊销：`revokeAllUserTokens()` 记录时间戳，Token `iat` 早于此时间即失效

### 5. 用户操作联动 Token 吊销

**问题**：管理员修改用户密码或禁用用户后，该用户的现有 Token 仍可使用。

**修复**：在 `PUT /api/users/:id` 路由中，检测到 `password` 或 `status=0` 变更时调用 `revokeAllUserTokens(id)`。

### 6. 文件上传安全加固

**问题**：上传接口无扩展名白名单、无文件大小校验、客户端 MIME 可伪造、保留原始扩展名（.php/.exe 等均可上传）、无 magic bytes 校验。

**修复**：
- MIME 白名单：仅允许 image/jpeg/png/gif/webp/svg+xml、video/mp4、pdf/zip/doc/docx/xls/xlsx
- 扩展名黑名单：.php/.exe/.sh/.bat/.js 等 20+ 种危险扩展名
- Magic bytes 校验：验证文件头字节与声明 MIME 一致
- SVG XSS 防护：检测 `<script>`、事件处理器、`javascript:`、`foreignObject` 等
- 文件大小校验：与 UPLOAD_MAX_SIZE 环境变量对齐
- 文件名安全化：nanoid(16) + 原始扩展名

### 7. CSP 收紧

**问题**：`styleSrc: ["'self'", "'unsafe-inline'"]` 降低安全防护。

**修复**：移除 `'unsafe-inline'`。API 服务器仅返回 JSON，不渲染前端 HTML，CSP 不影响 Ant Design 样式（由 admin 前端自己的服务器控制）。

### 8. MemoryCache 容量限制

**问题**：`MemoryCache` 使用无边界 Map，`keys()` 方法全量扫描无清理机制。高流量下内存持续增长。

**修复**：
- 最大 10,000 条目，超出时 LRU 淘汰（Map 头部）
- 每 30 秒定期清理过期条目（每批最多 500 条）
- get() 时 delete+re-set 实现 LRU 移动

### 9. 权限缓存容量限制

**问题**：`auth.ts` 中 `permCache` Map 无最大条目限制。

**修复**：增加 MAX 1000 条限制，超出时淘汰最早条目。

### 10. Ant Design 按需自动导入

**问题**：`main.ts` 中 `app.use(Antd)` 导入整个 Ant Design Vue 组件库，首屏 bundle 体积巨大。

**修复**：
- 安装 `unplugin-vue-components` + `unplugin-auto-import`
- 配置 `AntDesignVueComponentResolver` 按需导入组件
- 配置 `auto-import` 自动导入 Vue/Router/Pinia API
- 移除 `app.use(Antd)` 和手动 import

### 11. vue-router 版本号修复

**问题**：声明依赖 `vue-router@^5.0.5`，但 npm 注册表中最新版本为 5.0.4，pnpm install 失败。

**修复**：改为 `^5.0.4`（admin + web 两个包）。

### 12. 路由守卫服务端校验

**问题**：路由守卫直接读 `localStorage.getItem('token')` 和 `localStorage.getItem('permissions')` 判断权限。用户可在浏览器控制台手动设置这些值绕过前端守卫。

**修复**：
- 首次导航时调用 `auth.fetchUser()` → `GET /api/auth/me` 从服务端获取用户信息和权限
- 权限判断使用 Pinia store 中的服务端数据，而非 localStorage
- httpOnly cookie 自动携带，无需手动管理 token

### 13. Dashboard 加载状态

**问题**：Dashboard 数据加载过程中无任何反馈，失败时静默忽略。

**修复**：
- 骨架屏：4 个统计卡片 + 表格区域的 skeleton 动画
- 错误态：`a-result` 显示错误信息 + "重新加载"按钮
- 表格独立 loading 状态

---

# Fix Log — 续: 架构/安全/工程化深度修复

> 承接上方首次审计修复，本次聚焦安全加固、架构重构、工程化改进，共 13 项。

## 修复总览（本次）

| # | 类别 | 问题 | 修复 | Commit |
|---|------|------|------|--------|
| 14 | 🔴 安全 | Token 黑名单内存 Map 多实例不共享，认证绕过 | 移除内存黑名单，Access Token 改 5min 短生命周期，Refresh Token Redis 追踪 | `67edf7f` |
| 15 | 🔴 安全 | Refresh Token 泄露后可跨设备使用 | 设备指纹绑定（UA+Accept-Language HMAC），不匹配自动吊销 | `757083e` |
| 16 | 🔴 安全 | 注册/改密无密码强度校验 | 新增 passwordSchema：大小写+数字+特殊字符，前后端统一 | `54ac528` |
| 17 | 🟠 安全 | 权限存 JSON 字符串，无类型安全 | 新增 Permission/RolePermission 关系表，38 个权限定义 | `975239c` |
| 18 | 🟠 架构 | app.ts 手动 import 30+ 路由 | module-registry 自动发现注册 | `f392661` |
| 19 | 🟡 架构 | Service 无依赖注入，不可 mock | 构造函数 Token IoC 容器（单例/瞬态/循环依赖检测） | `ac2256d` |
| 20 | 🟡 架构 | middleware/auth.ts 400+ 行混合职责 | 抽取 auth-cookies.ts，middleware 仅保留守卫逻辑 | `89f5f14` |
| 21 | 🟡 架构 | 插件直接 import() 无校验/超时 | Zod Schema 校验 + 10s 超时 + 路径穿越防护 + 卸载支持 | `24276f7` |
| 22 | 🟡 架构 | shared 包无子路径导出，admin 用 axios 无类型 | 新增 ./schemas 子路径 + typed-client.ts 类型安全客户端 | `cb9362f` |
| 23 | 🟡 测试 | 新增代码无测试覆盖 | container.test.ts + auth-cookies.test.ts | `4ac94d9` |
| 24 | 🟡 CI | 无 PR Preview 环境 | preview.yml: 自动部署 + PR 评论地址 + 合并后清理 | `6c80713` |
| 25 | 🟡 运维 | 无错误追踪 | Sentry 集成：API 端 @sentry/node + 前端 @sentry/vue | `3e49c6f` |
| 26 | 🟡 构建 | Docker 无缓存挂载，.dockerignore 不全 | BuildKit cache mount + 精简 .dockerignore | `ed9e120` |

## 详细说明（本次）

### 14. Token 黑名单多实例失效修复

**问题**：`middleware/auth.ts` 中 `memoryBlacklist` Map 仅存在于单进程内存。多实例部署（PM2 cluster / Docker 多副本）下，A 实例吊销的 Token 在 B 实例仍然有效。

**修复**：
- 移除全部内存黑名单逻辑和相关定时器
- Access Token 默认有效期从 15m 缩短到 5min，短生命周期无需黑名单
- Refresh Token JTI 存入 Redis Set（`jwt:refresh:user:{userId}`），吊销只需 `SREM`
- 新增 Refresh Token Rotation：每次 `POST /auth/refresh` 吊销旧 JTI、签发新对
- 登出同时将 Access Token 加入黑名单 + 从 Redis 移除 Refresh Token JTI
- 无 Redis 时拒绝 Token 服务（fail-fast），不提供不安全降级

### 15. Refresh Token 设备指纹绑定

**问题**：Refresh Token 泄露后，攻击者可在任意设备使用。

**修复**：
- `generateDeviceFingerprint(c)`: 基于 `User-Agent|Accept-Language|Accept-Encoding` 做 HMAC-SHA256，取前 16 字符
- Refresh Token 签发时指纹存入 Redis JSON `{ userId, fp }`
- 刷新时校验 Redis 中的指纹一致性，不匹配 → 吊销该 Token + 返回 401
- 指纹纯服务端计算，客户端不可篡改

### 16. 密码复杂度策略

**问题**：注册 Schema 仅 `z.string().min(8).max(128)`，无强度要求。

**修复**：新增 `passwordSchema`：8-128 字符 + 至少 1 个大写 + 1 个小写 + 1 个数字 + 1 个特殊字符。通过 `@dotcms/shared/schemas` 前后端共享。登录不强制（避免拦截合法用户）。

### 17. RBAC 关系表

**问题**：`Role.permissions` 是 JSON 字符串（`["article:*", "user:read"]`），无法在数据库层查询/约束/外键，运行时 JSON.parse 无类型安全。

**修复**：
- 新增 `Permission` 表（resource + action + label，联合唯一索引）
- 新增 `RolePermission` 关联表（roleId + permissionId，级联删除）
- 权限查询优先查 JOIN 表，降级到 JSON 字段
- 种子数据：38 个权限定义（与路由 requirePermission 字符串对齐）
- `GET /roles/permissions` 返回按 resource 分组的权限树

### 18. app.ts 模块化注册

**问题**：`app.ts` 手动 import 30+ 路由文件并逐个 `app.route()`，新增模块必须改两处。

**修复**：新增 `module-registry.ts`，扫描 `routes/` 目录自动发现。支持两种导出方式：`register(app)` 函数 / `*Routes` Hono 实例。app.ts 从 ~150 行缩减到 ~120 行。

### 19. DI 容器

**问题**：Service 直接 `import { prisma }` 和 `getRedisClient()` 全局函数，测试时无法 mock。

**修复**：新增 `container.ts`（构造函数 Token IoC），支持 singleton/transient/instance 注册 + 循环依赖检测。bootstrap 中注册 prisma/logger/cache/redis。

### 20. Auth/Cookie 逻辑解耦

**问题**：`middleware/auth.ts` 混合 Cookie 管理、设备指纹、Token 生成、中间件守卫，400+ 行。

**修复**：抽取 `services/auth-cookies.ts`（Cookie 读写、设备指纹、parseExpiry），middleware 仅保留守卫 + Token 管理 + 权限检查（~230 行）。

### 21. 插件沙箱化加载

**问题**：`plugin-loader.ts` 直接 `import()` 执行任意代码，无校验、无超时、无路径限制。

**修复**：Zod 校验 plugin.json、install/uninstall 10s 超时、readLocalFile 路径穿越防护、引擎版本 semver 兼容性检查、unloadPlugin 卸载 + healthCheckPlugins 健康检查。

### 22. Shared 包 + 类型安全客户端

**问题**：`@dotcms/shared` exports 仅 `.` 但代码导入 `@dotcms/shared/schemas`；Admin 用 axios 无端到端类型安全。

**修复**：package.json 新增 `./schemas` 和 `./plugin-types` 子路径导出。Admin 新增 `typed-client.ts`（fetch-based，含 auth/articles/users/roles 等领域方法）。保留 axios 客户端向后兼容。

### 23. 测试补充

新增 `container.test.ts`（注册/解析/循环依赖/reset）和 `auth-cookies.test.ts`（parseExpiry/getCookie/setAuthCookies/fingerprint）。

### 24. PR Preview 流水线

`preview.yml`：PR 打开/更新 → build + test → SSH 部署到自有服务器（端口偏移 `3000 + PR号*10`）→ PR 评论自动更新预览地址 → 合并/关闭后自动清理。需配置 `PREVIEW_SERVER_HOST`/`USER`/`SSH_KEY`。

### 25. Sentry 错误追踪

- API 端：`@sentry/node` + prismaIntegration，自动捕获未知错误 + 性能追踪
- Admin 端：`@sentry/vue` + browserTracingIntegration + replayIntegration（1% 采样）
- 环境变量：`SENTRY_DSN`（API）、`VITE_SENTRY_DSN`（Admin）
- 未设置 DSN 时自动跳过，零侵入

### 26. Docker 构建优化

Dockerfile 新增 `--mount=type=cache,target=/root/.local/share/pnpm/store` 加速重复构建。.dockerignore 新增排除 tests/.github/CHANGELOG/.husky 等。
