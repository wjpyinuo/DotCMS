#!/bin/bash
# 奇点全站 - 生产环境一键部署脚本
# 用法: sudo bash scripts/deploy.sh your-domain.com
set -e

DOMAIN=${1:-""}
APP_DIR="/opt/qidian-cms"
APP_USER="www-data"
REPO_URL="https://github.com/wjpyinuo/Qidot_Private_qiyejianzhanquanzhan.git"
LOG_DIR="/var/log/qidian-cms"

echo "🏗️  奇点全站 - 生产部署"
echo "========================="

# 检查 root
if [ "$EUID" -ne 0 ]; then
  echo "❌ 请使用 sudo 运行此脚本"
  echo "   sudo bash scripts/deploy.sh your-domain.com"
  exit 1
fi

# ========== 1. 系统依赖 ==========
echo ""
echo "📦 [1/8] 安装系统依赖..."

# Node.js 20
if ! command -v node &> /dev/null; then
  echo "   安装 Node.js 20..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash - > /dev/null 2>&1
  apt-get install -y nodejs > /dev/null 2>&1
fi
echo "   ✅ Node.js $(node -v)"

# Git
if ! command -v git &> /dev/null; then
  apt-get install -y git > /dev/null 2>&1
fi
echo "   ✅ Git $(git --version | awk '{print $3}')"

# PM2
if ! command -v pm2 &> /dev/null; then
  npm install -g pm2 > /dev/null 2>&1
fi
echo "   ✅ PM2 $(pm2 -v)"

# Nginx
if ! command -v nginx &> /dev/null; then
  apt-get install -y nginx > /dev/null 2>&1
fi
echo "   ✅ Nginx $(nginx -v 2>&1 | awk -F/ '{print $2}')"

# ========== 2. 部署代码 ==========
echo ""
echo "📂 [2/8] 部署代码..."

if [ -d "$APP_DIR" ]; then
  echo "   更新现有代码..."
  cd "$APP_DIR"
  git pull origin main
else
  echo "   克隆仓库..."
  git clone "$REPO_URL" "$APP_DIR"
  cd "$APP_DIR"
fi

chown -R "$APP_USER":"$APP_USER" "$APP_DIR"
echo "   ✅ 代码就绪"

# ========== 3. 安装依赖 ==========
echo ""
echo "📦 [3/8] 安装 Node 依赖..."
cd "$APP_DIR"
npm install --production > /dev/null 2>&1
echo "   ✅ 依赖安装完成"

# ========== 4. 环境配置 ==========
echo ""
echo "⚙️  [4/8] 配置环境..."

if [ ! -f "$APP_DIR/.env" ]; then
  cp "$APP_DIR/.env.example" "$APP_DIR/.env"

  # 生成随机 JWT 密钥
  JWT_KEY=$(openssl rand -hex 32)
  sed -i "s/your-super-secret-key-change-this/$JWT_KEY/" "$APP_DIR/.env"

  # 设置站点 URL
  if [ -n "$DOMAIN" ]; then
    sed -i "s|http://localhost:3000|https://$DOMAIN|" "$APP_DIR/.env"
  fi

  echo "   ✅ .env 已生成（JWT 密钥已随机生成）"
else
  echo "   ✅ .env 已存在，跳过"
fi

# ========== 5. 数据库 ==========
echo ""
echo "🗄️  [5/8] 初始化数据库..."
cd "$APP_DIR"

mkdir -p data uploads plugins templates

npx prisma generate --schema=src/database/prisma/schema.prisma > /dev/null 2>&1
npx prisma db push --schema=src/database/prisma/schema.prisma --skip-generate > /dev/null 2>&1

if [ -f src/database/seed.js ]; then
  node src/database/seed.js 2>/dev/null || true
fi

chown -R "$APP_USER":"$APP_USER" "$APP_DIR/data" "$APP_DIR/uploads"
echo "   ✅ 数据库就绪"

# ========== 6. Nginx 配置 ==========
echo ""
echo "🌐 [6/8] 配置 Nginx..."

if [ -n "$DOMAIN" ]; then
  cat > /etc/nginx/sites-available/qidian-cms << NGINX_CONF
server {
    listen 80;
    server_name $DOMAIN;

    client_max_body_size 50M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
        proxy_read_timeout 300s;
    }

    # 静态资源缓存
    location /uploads/ {
        proxy_pass http://127.0.0.1:3000;
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    # 后台不缓存
    location /admin {
        proxy_pass http://127.0.0.1:3000;
        add_header Cache-Control "no-cache, no-store";
    }

    # API 不缓存
    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        add_header Cache-Control "no-cache";
    }
}
NGINX_CONF

  ln -sf /etc/nginx/sites-available/qidian-cms /etc/nginx/sites-enabled/
  rm -f /etc/nginx/sites-enabled/default

  nginx -t > /dev/null 2>&1 && systemctl reload nginx
  echo "   ✅ Nginx 配置完成 ($DOMAIN)"
else
  echo "   ⚠️ 未提供域名，跳过 Nginx 配置"
  echo "   后续可用: sudo bash scripts/deploy.sh your-domain.com"
fi

# ========== 7. PM2 启动 ==========
echo ""
echo "🚀 [7/8] 启动应用..."

mkdir -p "$LOG_DIR"

cd "$APP_DIR"
pm2 start ecosystem.config.json
pm2 save

# 设置开机自启
pm2 startup systemd -u "$APP_USER" --hp /home/"$APP_USER" > /dev/null 2>&1 || true

echo "   ✅ 应用已启动"

# ========== 8. SSL 证书 ==========
echo ""
echo "🔒 [8/8] SSL 证书..."

if [ -n "$DOMAIN" ]; then
  if command -v certbot &> /dev/null; then
    echo "   正在申请 Let's Encrypt 证书..."
    certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --email admin@"$DOMAIN" --redirect > /dev/null 2>&1 && \
      echo "   ✅ SSL 证书已配置 (HTTPS)" || \
      echo "   ⚠️ SSL 申请失败，请手动运行: certbot --nginx -d $DOMAIN"
  else
    echo "   ⚠️ certbot 未安装，安装命令："
    echo "   apt install -y certbot python3-certbot-nginx"
    echo "   certbot --nginx -d $DOMAIN"
  fi
else
  echo "   ⚠️ 需要域名才能申请 SSL 证书"
fi

# ========== 完成 ==========
echo ""
echo "========================="
echo "✅ 部署完成！"
echo ""
echo "📍 访问地址："
if [ -n "$DOMAIN" ]; then
  echo "   前台: https://$DOMAIN"
  echo "   后台: https://$DOMAIN/admin"
else
  echo "   前台: http://$(hostname -I | awk '{print $1}'):3000"
  echo "   后台: http://$(hostname -I | awk '{print $1}'):3000/admin"
fi
echo ""
echo "🔑 默认账号: admin / admin123"
echo "   ⚠️ 请立即登录后台修改密码！"
echo ""
echo "📋 常用命令："
echo "   pm2 status              # 查看状态"
echo "   pm2 logs qidian-cms     # 查看日志"
echo "   pm2 restart qidian-cms  # 重启"
echo "   cd $APP_DIR && git pull && pm2 restart qidian-cms  # 更新"
echo "========================="
