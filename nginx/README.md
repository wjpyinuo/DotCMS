# Nginx TLS 反向代理

## 证书配置

### 开发环境
启动时自动使用自签名证书（已生成在 `certs/` 目录）。

### 生产环境 — Let's Encrypt

```bash
# 1. 安装 certbot
apt install certbot

# 2. 申请证书
certbot certonly --standalone -d your-domain.com

# 3. 复制到 nginx/certs/
cp /etc/letsencrypt/live/your-domain.com/fullchain.pem nginx/certs/
cp /etc/letsencrypt/live/your-domain.com/privkey.pem nginx/certs/

# 4. 设置自动续签 crontab
0 3 * * * certbot renew --post-hook "docker compose restart nginx"
```

## 端口映射

| 端口 | 用途 |
|------|------|
| 80   | HTTP → 自动 301 跳转 HTTPS |
| 443  | HTTPS 统一入口 |

可通过环境变量 `HTTP_PORT` / `HTTPS_PORT` 修改。
