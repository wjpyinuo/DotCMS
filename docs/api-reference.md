# API 参考文档

所有 API 返回统一 JSON 格式：

```json
{
  "code": 0,
  "message": "success",
  "data": { ... }
}
```

错误响应：

```json
{
  "code": 400,
  "message": "参数错误"
}
```

## 认证

所有需要认证的接口必须在请求头中携带 JWT Token：

```
Authorization: Bearer <token>
```

Token 通过 `/api/auth/login` 获取，有效期 7 天。

---

## 🔓 公开接口（无需认证）

### 认证

| 方法 | 路径 | 说明 | 限流 |
|------|------|------|------|
| POST | `/api/auth/login` | 用户登录 | 15次/15min |
| POST | `/api/auth/register` | 用户注册 | 15次/15min |
| POST | `/api/auth/phone-register` | 手机号注册 | 15次/15min |
| POST | `/api/auth/phone-login` | 手机号登录 | 15次/15min |

**POST /api/auth/login**

请求体：
```json
{
  "username": "admin",
  "password": "your-password"
}
```

响应：
```json
{
  "code": 0,
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "user": {
      "id": "uuid",
      "username": "admin",
      "email": "admin@example.com",
      "nickname": "管理员",
      "role": { "name": "超级管理员", "permissions": ["*"] }
    }
  }
}
```

### 短信

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/sms/send` | 发送验证码 |
| POST | `/api/sms/verify` | 验证码校验 |

### OAuth

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/oauth/providers` | 获取可用 OAuth 提供商 |
| GET | `/api/oauth/:provider/url` | 获取授权 URL |
| GET | `/api/oauth/:provider/callback` | OAuth 回调 |

### 公开内容

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/categories` | 分类列表（树形） |
| GET | `/api/tags` | 标签列表 |
| GET | `/api/navigations` | 导航列表 |
| GET | `/api/links` | 友情链接 |
| GET | `/api/comments/article/:articleId` | 文章评论 |
| POST | `/api/forms/:slug/submit` | 表单提交 |
| POST | `/api/inquiries` | 询价提交 |

### 客服（公开）

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/customer-service/session` | 创建会话 |
| POST | `/api/customer-service/session/:id/message` | 发送消息 |
| GET | `/api/customer-service/session/:id/messages` | 获取消息历史 |
| POST | `/api/customer-service/session/:id/close` | 关闭会话 |
| GET | `/api/customer-service/providers` | 获取可用 AI 提供商 |

### 抽奖（公开）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/lottery/active` | 进行中的活动 |
| GET | `/api/lottery/activities/:id` | 活动详情 |
| GET | `/api/lottery/activities/:id/winners` | 最近中奖 |

---

## 🔐 用户接口（需登录）

### 个人中心

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/auth/me` | 获取当前用户信息 |
| PUT | `/api/auth/me` | 更新个人信息 |
| POST | `/api/auth/password` | 修改密码 |

### 会员中心

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/member/dashboard` | 会员仪表盘 |
| GET | `/api/member/profile` | 个人资料 |
| PUT | `/api/member/profile` | 更新资料 |
| POST | `/api/member/checkin` | 每日签到 |
| GET | `/api/member/points` | 积分明细 |
| GET | `/api/member/levels` | 等级列表 |
| GET | `/api/member/messages` | 站内消息 |
| PUT | `/api/member/messages/:id/read` | 标记已读 |
| GET | `/api/member/messages/unread` | 未读数 |

### 收藏

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/favorites/toggle` | 切换收藏 |
| GET | `/api/favorites/my` | 我的收藏 |
| GET | `/api/favorites/check/:articleId` | 检查收藏状态 |

### 抽奖（用户）

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/lottery/activities/:id/draw` | 参与抽奖 |
| GET | `/api/lottery/my-draws` | 我的抽奖 |
| GET | `/api/lottery/my-records` | 我的中奖记录 |
| POST | `/api/lottery/records/:id/claim` | 领取奖品 |

---

## 🛡️ 管理接口（需认证 + 权限）

权限格式：`资源:操作`，如 `article:create`。通配符 `*` 表示所有权限。

### 仪表盘

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/dashboard/overview` | 概览数据 | 登录即可 |
| GET | `/api/dashboard/trends` | 趋势数据 | 登录即可 |
| GET | `/api/dashboard/system` | 系统信息 | `config:manage` |

### 用户管理

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/users` | 用户列表 | 登录即可 |
| POST | `/api/users` | 创建用户 | `user:create` |
| PUT | `/api/users/:id` | 更新用户 | `user:update` |
| DELETE | `/api/users/:id` | 删除用户 | `user:delete` |

### 角色管理

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/roles` | 角色列表 | 登录即可 |
| POST | `/api/roles` | 创建角色 | `role:create` |
| PUT | `/api/roles/:id` | 更新角色 | `role:update` |
| DELETE | `/api/roles/:id` | 删除角色 | `role:delete` |

### 文章管理

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/articles` | 文章列表 | 登录即可 |
| GET | `/api/articles/:id` | 文章详情 | 登录即可 |
| POST | `/api/articles` | 创建文章 | `article:create` |
| PUT | `/api/articles/:id` | 更新文章 | `article:update` |
| DELETE | `/api/articles/:id` | 删除文章 | `article:delete` |
| POST | `/api/articles/batch` | 批量操作 | `article:update` |

### 分类管理

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/api/categories` | 创建分类 | `category:create` |
| PUT | `/api/categories/:id` | 更新分类 | `category:update` |
| DELETE | `/api/categories/:id` | 删除分类 | `category:delete` |

### 页面管理

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/pages` | 页面列表 | 登录即可 |
| GET | `/api/pages/:id` | 页面详情 | 登录即可 |
| POST | `/api/pages` | 创建页面 | `page:create` |
| PUT | `/api/pages/:id` | 更新页面 | `page:update` |
| DELETE | `/api/pages/:id` | 删除页面 | `page:delete` |

### 媒体管理

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/media` | 媒体列表 | 登录即可 |
| POST | `/api/media/upload` | 单文件上传 | 登录即可 |
| POST | `/api/media/upload/multiple` | 多文件上传（≤20） | 登录即可 |
| DELETE | `/api/media/:id` | 删除媒体 | `media:delete` |

### 评论管理

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/comments` | 全部评论 | `comment:manage` |
| PUT | `/api/comments/:id/review` | 审核评论 | `comment:manage` |
| PUT | `/api/comments/batch-review` | 批量审核 | `comment:manage` |
| DELETE | `/api/comments/:id` | 删除评论 | `comment:delete` |

### 产品 SKU

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/product-attributes` | 属性列表 | 公开 |
| POST | `/api/product-attributes` | 创建属性 | `product:manage` |
| GET | `/api/products/:id/skus` | SKU 列表 | 公开 |
| PUT | `/api/products/:id/skus` | 批量更新 SKU | `product:manage` |
| PUT | `/api/products/skus/:id/stock` | 更新库存 | `product:manage` |

### 自定义内容模型

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/content-models` | 模型列表 | `model:manage` |
| POST | `/api/content-models` | 创建模型 | `model:manage` |
| PUT | `/api/content-models/:id` | 更新模型 | `model:manage` |
| DELETE | `/api/content-models/:id` | 删除模型 | `model:manage` |
| GET | `/api/content-models/:id/fields` | 字段列表 | `model:manage` |
| POST | `/api/content-models/:id/fields` | 创建字段 | `model:manage` |
| GET | `/api/content-models/:id/entries` | 数据列表 | 登录即可 |
| POST | `/api/content-models/:id/entries` | 创建数据 | 登录即可 |

### SEO 管理

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/seo/redirects` | 重定向列表 | `seo:manage` |
| POST | `/api/seo/redirects` | 创建重定向 | `seo:manage` |
| PUT | `/api/seo/redirects/:id` | 更新重定向 | `seo:manage` |
| DELETE | `/api/seo/redirects/:id` | 删除重定向 | `seo:manage` |

### 系统配置

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/config` | 获取配置 | 登录即可 |
| PUT | `/api/config` | 更新配置 | `config:manage` |
| GET | `/api/config/domains` | 域名列表 | `config:manage` |
| POST | `/api/config/domains` | 添加域名 | `config:manage` |
| DELETE | `/api/config/domains/:id` | 删除域名 | `config:manage` |

### 插件 & Webhook

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/plugins` | 插件列表 | `plugin:manage` |
| PUT | `/api/plugins/:id/toggle` | 启用/禁用 | `plugin:manage` |
| DELETE | `/api/plugins/:id` | 删除插件 | `plugin:manage` |
| GET | `/api/webhooks` | Webhook 列表 | `plugin:manage` |
| POST | `/api/webhooks` | 创建 Webhook | `plugin:manage` |
| POST | `/api/webhooks/:id/test` | 测试 Webhook | `plugin:manage` |

### 数据导入导出

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/export/articles` | 导出文章 | `article:read` |
| POST | `/api/import/articles` | 导入文章 | `article:create` |
| GET | `/api/export/categories` | 导出分类 | `category:read` |
| GET | `/api/export/users` | 导出用户 | `user:read` |

### 操作日志

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/logs` | 操作日志 | `log:view` |

### 系统清理

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/system/cleanup/jobs` | 清理任务列表 | `config:manage` |
| POST | `/api/system/cleanup/run-all` | 执行所有清理 | `config:manage` |
| POST | `/api/system/cleanup/:job` | 执行单个清理 | `config:manage` |

---

## 分页参数

所有列表接口支持分页：

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| page | number | 1 | 页码 |
| pageSize | number | 20 | 每页条数（最大 100） |
| keyword | string | - | 搜索关键词 |
| sort | string | createdAt | 排序字段 |
| order | string | desc | 排序方向（asc/desc） |

分页响应格式：

```json
{
  "code": 0,
  "data": {
    "list": [...],
    "pagination": {
      "page": 1,
      "pageSize": 20,
      "total": 156,
      "totalPages": 8
    }
  }
}
```

## HTTP 状态码

| 状态码 | 含义 |
|--------|------|
| 200 | 成功 |
| 201 | 创建成功 |
| 400 | 请求参数错误 |
| 401 | 未认证（Token 缺失或过期） |
| 403 | 无权限 |
| 404 | 资源不存在 |
| 429 | 请求过于频繁 |
| 500 | 服务器内部错误 |
