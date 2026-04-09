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
