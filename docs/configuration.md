# 配置参考

## 环境变量 (.env)

### 数据库

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `DATABASE_URL` | `file:./data/webbuilder.db` | 数据库连接字符串 |
| MySQL 格式 | `mysql://user:pass@host:3306/dbname` | 生产环境推荐 |
| SQLite 格式 | `file:./data/webbuilder.db` | 仅开发环境 |

### 服务

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `PORT` | `3000` | 服务端口 |
| `NODE_ENV` | `development` | 运行环境 (development/production) |
| `SITE_URL` | `http://localhost:3000` | 站点地址 |
| `CORS_ORIGIN` | - | 跨域白名单（逗号分隔） |

### 安全

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `JWT_SECRET` | - | JWT 签名密钥（安装时生成） |
| `ENCRYPTION_KEY` | - | AES 加密密钥（安装时生成） |
| `RATE_LIMIT_MAX` | `200` | 全局限流（次/15min） |

### AI 服务（可选）

| 变量 | 说明 |
|------|------|
| `MIMO_API_KEY` | 小米 MiMo API 密钥 |
| `TONGYI_API_KEY` | 通义千问 API 密钥 |
| `DEEPSEEK_API_KEY` | DeepSeek API 密钥 |

### 邮件（可选）

| 变量 | 说明 |
|------|------|
| `SMTP_HOST` | SMTP 服务器 |
| `SMTP_PORT` | SMTP 端口 (465/587) |
| `SMTP_USER` | SMTP 用户名 |
| `SMTP_PASS` | SMTP 密码 |
| `SMTP_FROM` | 发件人地址 |

### 短信（可选）

| 变量 | 说明 |
|------|------|
| `SMS_PROVIDER` | 短信服务商 |
| `SMS_API_KEY` | 短信 API 密钥 |
| `SMS_SIGN` | 短信签名 |

---

## 系统配置（数据库）

系统配置存储在 `system_configs` 表中，可通过后台或 API 修改。

### 通用配置

| Key | 默认值 | 说明 |
|-----|--------|------|
| `site.name` | `我的企业网站` | 站点名称 |
| `site.url` | - | 站点地址 |
| `site.logo` | - | 站点 Logo |
| `site.icp` | - | ICP 备案号 |
| `site.description` | - | 站点描述 |
| `site.keywords` | - | 站点关键词 |

### SEO 配置

| Key | 默认值 | 说明 |
|-----|--------|------|
| `seo.title_suffix` | ` - 站点名` | 标题后缀 |
| `seo.robots` | `index,follow` | 默认 Robots |
| `seo.baidu_verify` | - | 百度站长验证 |
| `seo.google_verify` | - | Google Search Console 验证 |

### 会员配置

| Key | 默认值 | 说明 |
|-----|--------|------|
| `member.register_enabled` | `true` | 是否允许注册 |
| `member.checkin_points` | `10` | 签到积分 |
| `member.register_points` | `100` | 注册赠送积分 |
| `member.level_thresholds` | `[100,500,2000,10000]` | 等级积分阈值 |

### 安全配置

| Key | 说明 |
|-----|------|
| `security.jwt_secret` | JWT 密钥 |
| `security.encryption_key` | 加密密钥 |
| `security.allowed_domains` | 允许的域名列表 |

### API 获取配置

```
GET /api/config
Authorization: Bearer <token>

Response:
{
  "code": 0,
  "data": {
    "site": { "name": "...", "url": "..." },
    "seo": { ... },
    "member": { ... }
  }
}
```

### API 更新配置

```
PUT /api/config
Authorization: Bearer <token>

{
  "updates": {
    "site.name": "新站点名称",
    "seo.title_suffix": " | 新后缀"
  }
}
```

---

## PM2 配置 (ecosystem.config.json)

```json
{
  "apps": [{
    "name": "qidot-cms",
    "script": "src/app.js",
    "instances": "max",
    "exec_mode": "cluster",
    "env": {
      "NODE_ENV": "production",
      "PORT": 3000
    },
    "max_memory_restart": "512M",
    "error_file": "logs/pm2-error.log",
    "out_file": "logs/pm2-out.log",
    "merge_logs": true
  }]
}
```

## Docker 配置

```yaml
# docker-compose.yml
services:
  app:
    build: .
    ports: ["3000:3000"]
    environment:
      - DATABASE_URL=mysql://root:password@db:3306/qidot
      - NODE_ENV=production
    depends_on: [db]

  db:
    image: mysql:8.0
    environment:
      MYSQL_ROOT_PASSWORD: password
      MYSQL_DATABASE: qidot
    volumes:
      - mysql_data:/var/lib/mysql

volumes:
  mysql_data:
```
