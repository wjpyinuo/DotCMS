# 部署指南

## Docker 部署（推荐）

### 快速启动

```bash
docker compose up -d
```

### 自定义构建

```bash
# 构建镜像
docker build -t qidot-cms:latest .

# 运行
docker run -d \
  --name qidot \
  -p 3000:3000 \
  -e DATABASE_URL="mysql://user:pass@host:3306/qidot" \
  -e NODE_ENV=production \
  -v qidot_uploads:/app/uploads \
  qidot-cms:latest
```

## PM2 部署

### 安装

```bash
npm install -g pm2
```

### 启动

```bash
# 使用配置文件
pm2 start ecosystem.config.json

# 或直接启动
pm2 start src/app.js --name qidot-cms -i max
```

### 常用命令

```bash
pm2 list              # 查看状态
pm2 logs qidot-cms    # 查看日志
pm2 restart qidot-cms # 重启
pm2 stop qidot-cms    # 停止
pm2 monit             # 监控面板
pm2 save              # 保存进程列表
pm2 startup           # 设置开机启动
```

## Nginx 配置

### 反向代理

```nginx
upstream qidot {
    server 127.0.0.1:3000;
    keepalive 32;
}

server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate     /etc/nginx/ssl/cert.pem;
    ssl_certificate_key /etc/nginx/ssl/key.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;

    # 安全头（应用已设置，Nginx 再加一层）
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    # 上传大小限制
    client_max_body_size 20m;

    # 静态资源
    location /uploads/ {
        alias /path/to/qidot/uploads/;
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    location /admin/assets/ {
        alias /path/to/qidot/admin/dist/assets/;
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # WebSocket 支持（客服系统）
    location /ws {
        proxy_pass http://qidot;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_read_timeout 86400;
    }

    # API 和页面
    location / {
        proxy_pass http://qidot;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 10s;
        proxy_read_timeout 30s;
    }
}
```

## HTTPS 配置

### Let's Encrypt（免费）

```bash
# 安装 certbot
apt install certbot python3-certbot-nginx

# 申请证书
certbot --nginx -d your-domain.com

# 自动续期
certbot renew --dry-run
```

## 备份策略

### 数据库备份

```bash
# MySQL
mysqldump -u root -p qidot > backup_$(date +%Y%m%d).sql

# 自动备份（crontab）
0 2 * * * mysqldump -u root -pPASS qidot > /backups/qidot_$(date +\%Y\%m\%d).sql
```

### 文件备份

```bash
# 备份 uploads 和 config
tar -czf backup_$(date +%Y%m%d).tar.gz uploads/ config/ .env
```

## 性能调优

### Node.js

```bash
# 增加内存限制
node --max-old-space-size=1024 src/app.js

# PM2 集群模式（利用多核）
pm2 start src/app.js -i max
```

### MySQL

```ini
# my.cnf
[mysqld]
innodb_buffer_pool_size = 512M
innodb_log_file_size = 128M
max_connections = 200
query_cache_size = 64M
```

### 监控

```bash
# PM2 监控
pm2 monit

# 健康检查
curl http://localhost:3000/api/dashboard/system
```
