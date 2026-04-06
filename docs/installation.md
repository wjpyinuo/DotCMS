# 安装指南

## 环境要求

| 依赖 | 最低版本 | 说明 |
|------|----------|------|
| Node.js | 18.0 | 推荐 20 LTS |
| MySQL | 8.0 | 生产环境必需 |
| npm | 9.0 | 随 Node.js 安装 |
| Git | 2.x | 克隆代码 |

## 方式一：Docker 部署（推荐）

```bash
# 克隆项目
git clone <repo-url> qidot-cms
cd qidot-cms

# 启动服务（MySQL + 应用）
docker compose up -d

# 查看日志
docker compose logs -f app
```

服务启动后访问：
- 前台：http://localhost:3000
- 后台：http://localhost:3000/admin
- 安装向导：http://localhost:3000/install

## 方式二：手动安装

### 1. 克隆代码

```bash
git clone <repo-url> qidot-cms
cd qidot-cms
```

### 2. 安装依赖

```bash
npm install
```

### 3. 配置环境变量

```bash
cp .env.example .env
```

编辑 `.env`：

```env
# 数据库连接（二选一）
DATABASE_URL="mysql://用户名:密码@localhost:3306/qidot_cms"
# DATABASE_URL="file:./data/webbuilder.db"  # SQLite（仅开发）

# 服务端口
PORT=3000

# 运行环境
NODE_ENV=production

# 站点地址
SITE_URL="https://your-domain.com"

# 跨域配置（多个用逗号分隔）
CORS_ORIGIN="https://your-domain.com,https://admin.your-domain.com"

# JWT 密钥（安装时自动生成）
JWT_SECRET="your-jwt-secret-here"

# 加密密钥（安装时自动生成）
ENCRYPTION_KEY="your-encryption-key-here"
```

### 4. 初始化数据库

```bash
# 生成 Prisma Client
npm run db:generate

# 推送数据库结构
npm run db:push

# （可选）填充种子数据
npm run db:seed
```

### 5. 启动服务

```bash
# 开发模式（热重载）
npm run dev

# 生产模式
npm start
```

### 6. 完成安装

访问 http://localhost:3000/install 进入安装向导。

安装向导将：
1. 检测环境（Node 版本、目录权限、数据库连接）
2. 配置站点名称和管理员账号
3. 初始化数据库（角色、分类、导航、默认页面）
4. 生成安全密钥
5. **锁定安装入口**（安装后 /install 不可再次访问）

## 生产环境部署

### PM2 进程管理

```bash
# 安装 PM2
npm install -g pm2

# 启动应用
pm2 start ecosystem.config.json

# 设置开机启动
pm2 startup
pm2 save
```

### Nginx 反向代理

```nginx
server {
    listen 80;
    server_name your-domain.com;

    # 强制 HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;

    # 安全头（应用已设置，Nginx 再加一层）
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;

    # 静态资源缓存
    location /uploads/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    # 反向代理
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## 安装后检查清单

- [ ] 修改默认管理员密码
- [ ] 配置 HTTPS（生产环境必须）
- [ ] 设置 CORS_ORIGIN 环境变量
- [ ] 配置备份策略
- [ ] 检查 `config/installed.json` 是否存在（安装锁定标志）
- [ ] 确认防火墙只开放 80/443 端口
- [ ] 配置邮件服务（用于通知）
- [ ] （可选）配置 AI 客服 API Key
