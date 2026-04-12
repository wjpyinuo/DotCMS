#!/bin/sh
# DotCMS 首次部署初始化
# 用法: sh setup.sh

set -e
cd "$(dirname "$0")"

# URL encode（处理密码中的特殊字符如 +, /, @, =）
urlencode() {
  python3 -c "import urllib.parse, sys; print(urllib.parse.quote(sys.argv[1], safe=''))" "$1"
}

echo "🔐 生成密钥文件..."
mkdir -p secrets
openssl rand -base64 48 | tr -d '\n' > secrets/mysql_root_password.txt
openssl rand -base64 48 | tr -d '\n' > secrets/mysql_password.txt
openssl rand -base64 24 | tr -d '\n' > secrets/redis_password.txt
openssl rand -base64 48 | tr -d '\n' > secrets/jwt_secret.txt
echo "  ✓ secrets/mysql_root_password.txt"
echo "  ✓ secrets/mysql_password.txt"
echo "  ✓ secrets/redis_password.txt"
echo "  ✓ secrets/jwt_secret.txt"

echo ""
echo "📄 生成 .env..."
if [ ! -f .env ]; then
  cp .env.example .env
  # 填入生成的密码
  MYSQL_PW=$(cat secrets/mysql_password.txt)
  REDIS_PW=$(cat secrets/redis_password.txt)
  JWT_SC=$(cat secrets/jwt_secret.txt)
  ENC_KEY=$(openssl rand -hex 32)

  sed -i "s|DATABASE_URL=.*|DATABASE_URL=\"mysql://dotcms:$(urlencode "${MYSQL_PW}")@db:3306/cms?charset=utf8mb4\"|" .env
  sed -i "s|^MYSQL_PASSWORD=.*|MYSQL_PASSWORD=${MYSQL_PW}|" .env
  # 同步 MYSQL_ROOT_PASSWORD（Docker secrets 优先，但本地开发也需要）
  MYSQL_ROOT_PW=$(cat secrets/mysql_root_password.txt)
  sed -i "s|^MYSQL_ROOT_PASSWORD=.*|MYSQL_ROOT_PASSWORD=${MYSQL_ROOT_PW}|" .env
  sed -i "s|^REDIS_PASSWORD=.*|REDIS_PASSWORD=${REDIS_PW}|" .env
  sed -i "s|^REDIS_URL=.*|REDIS_URL=redis://:$(urlencode "${REDIS_PW}")@redis:6379/0|" .env
  sed -i "s|^JWT_SECRET=.*|JWT_SECRET=${JWT_SC}|" .env
  sed -i "s|^ENCRYPTION_KEY=.*|ENCRYPTION_KEY=${ENC_KEY}|" .env
  echo "  ✓ .env 已生成（请检查并修改 SITE_URL 等站点配置）"
else
  echo "  ⊘ .env 已存在，跳过"
fi

echo ""
echo "🔒 生成自签名 TLS 证书（开发用）..."
mkdir -p nginx/certs
if [ ! -f nginx/certs/fullchain.pem ]; then
  openssl req -x509 -nodes -days 365 \
    -newkey rsa:2048 \
    -keyout nginx/certs/privkey.pem \
    -out nginx/certs/fullchain.pem \
    -subj "/CN=localhost/O=DotCMS" 2>/dev/null
  echo "  ✓ 自签名证书已生成（生产环境请替换为 Let's Encrypt）"
else
  echo "  ⊘ 证书已存在，跳过"
fi

echo ""
echo "✅ 初始化完成！运行以下命令启动："
echo ""
echo "   # 安装依赖"
echo "   pnpm install"
echo ""
echo "   # 同步数据库 schema（含 siteId 等新字段）"
echo "   pnpm db:push"
echo ""
echo "   # 启动"
echo "   docker compose up -d"
echo ""
echo "   # 或本地开发"
echo "   pnpm dev"
