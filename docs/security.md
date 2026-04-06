# 安全指南

Qidot 采用**纵深防御 (Defense in Depth)** 策略，从网络层到数据层构建多道安全防线。

## 安全架构总览

```
┌─────────────────────────────────────────────────┐
│                  请求进入                         │
├─────────────────────────────────────────────────┤
│ Layer 1: 安全响应头 (Helmet + CSP + HSTS)        │
│ Layer 2: CORS 跨域策略                           │
│ Layer 3: 请求体大小限制 (1MB)                     │
│ Layer 4: API 限流 (200次/15min)                  │
│ Layer 5: CSRF 双重校验 (Origin + Referer)         │
│ Layer 6: JWT 认证 + 角色权限                      │
│ Layer 7: 输入校验 (express-validator)             │
│ Layer 8: SQL 注入防护 (Prisma 参数化查询)          │
│ Layer 9: XSS 防护 (Nunjucks autoescape)          │
│ Layer 10: 敏感数据加密 (AES-256-CBC)              │
│ Layer 11: 密码安全 (bcrypt cost=12)              │
├─────────────────────────────────────────────────┤
│                  数据库                           │
└─────────────────────────────────────────────────┘
```

## 1. HTTP 安全头

### Content-Security-Policy (CSP)

生产环境严格 CSP：

```
default-src 'self'
script-src 'self'                    # 禁止 inline/eval
style-src 'self' 'unsafe-inline'    # CSS 允许 inline（兼容 UI 库）
img-src 'self' data: https:
font-src 'self' https://fonts.gstatic.com
connect-src 'self' ws: wss:         # 允许 WebSocket
frame-src 'none'                    # 禁止 iframe
object-src 'none'                   # 禁止插件
upgrade-insecure-requests           # 强制 HTTPS
```

### HSTS (HTTP Strict Transport Security)

```
Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
```

### 其他安全头

| Header | 值 | 作用 |
|--------|---|------|
| X-Frame-Options | DENY | 防止点击劫持 |
| X-Content-Type-Options | nosniff | 防止 MIME 嗅探 |
| Referrer-Policy | strict-origin-when-cross-origin | 限制 Referer 泄露 |
| X-Powered-By | 已移除 | 不暴露技术栈 |

## 2. CORS 策略

**生产环境必须配置 `CORS_ORIGIN` 环境变量**：

```env
CORS_ORIGIN="https://your-domain.com,https://admin.your-domain.com"
```

未配置时，生产环境禁止所有跨域请求。

## 3. API 限流

### 全局限流
- 窗口：15 分钟
- 上限：200 次（可通过 `RATE_LIMIT_MAX` 调整）

### 敏感接口限流
- 登录、注册、短信等接口：15 次/15 分钟
- 通过 `strictRateLimiter()` 中间件实现

## 4. CSRF 防护

双重校验机制：
1. 有 `Origin` 头 → 校验 `Origin` 是否匹配 `SITE_URL`
2. 无 `Origin` 头 → 校验 `Referer` 是否匹配 `SITE_URL`

## 5. 认证与授权

### JWT Token

- 算法：HS256
- 有效期：7 天
- 存储：HttpOnly Cookie 或 Authorization Header

### 权限系统

```
用户 → 角色 → 权限列表

权限格式：资源:操作
示例：article:create, user:delete, config:manage

通配符：* 表示所有权限（仅超级管理员）
```

### 内置角色

| 角色 | 权限 |
|------|------|
| 超级管理员 | `*` (全部) |
| 编辑 | 文章、页面、分类、标签、媒体、评论 |
| 普通会员 | 前台阅读、评论、收藏 |

## 6. 密码安全

- **哈希算法**：bcrypt，cost factor = 12
- **强度要求**：至少 8 位，必须包含大小写字母和数字
- **存储**：只存哈希值，明文密码永不落盘

## 7. 数据加密

### AES-256-CBC 敏感字段加密

用于加密数据库中的敏感信息（手机号、地址等）：

```javascript
import { encryptField, decryptField } from './core/security/crypto.js';

// 存入数据库前加密
const encrypted = encryptField('13800138000');

// 读取后解密
const phone = decryptField(encrypted);
```

### 密钥管理

- `JWT_SECRET`：JWT 签名密钥，安装时自动生成 64 位随机字符串
- `ENCRYPTION_KEY`：AES 加密密钥，安装时自动生成
- 两个密钥存储在 `.env` 文件中，**不要提交到版本控制**

## 8. 安装锁定

安装完成后，`config/installed.json` 文件会被创建：

```json
{
  "installed": true,
  "version": "2.0.0",
  "installedAt": "2026-04-06T...",
  "adminUser": "admin"
}
```

- 安装入口 `/install` 拒绝所有写操作
- 如需重装，必须手动删除 `config/installed.json` 并清空数据库

## 9. 域名白名单

配置允许访问的域名：

```bash
# 后台 API
POST /api/config/domains
{
  "domain": "your-domain.com",
  "isMain": true
}
```

不在白名单的域名返回 403。

## 10. 操作日志

所有管理操作自动记录：

```json
{
  "userId": "uuid",
  "action": "article.create",
  "resource": "article",
  "resourceId": "uuid",
  "ip": "192.168.1.1",
  "userAgent": "Mozilla/5.0...",
  "createdAt": "2026-04-06T..."
}
```

## 11. 安全最佳实践

### 部署清单

- [ ] 启用 HTTPS（Let's Encrypt 免费证书）
- [ ] 配置 `CORS_ORIGIN` 环境变量
- [ ] 修改默认管理员密码
- [ ] 设置防火墙，只开放 80/443
- [ ] `.env` 文件权限设为 `600`
- [ ] 定期更新依赖 `npm audit fix`
- [ ] 配置自动备份

### 开发安全

- [ ] 永远不要在代码中硬编码密钥
- [ ] 所有用户输入必须校验
- [ ] 使用 Prisma 参数化查询，禁止拼接 SQL
- [ ] 敏感数据使用 `encryptField()` 加密
- [ ] 日志中不要记录密码、Token 等敏感信息

## 12. 已知限制与改进方向

| 当前状态 | 改进建议 |
|----------|----------|
| JWT 无刷新机制 | 实现 Refresh Token 双 Token 机制 |
| 无 RBAC 层级 | 支持角色继承和数据级权限 |
| 无登录设备管理 | 实现会话管理，支持踢出 |
| 无 2FA | 增加 TOTP 两步验证 |
| 无 IP 黑名单 | 实现 IP 封禁中间件 |
