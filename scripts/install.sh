#!/bin/bash
# WebBuilder CMS - 一键安装脚本
set -e

echo "🏗️  Qidot WebBuilder CMS 安装向导"
echo "====================================="

# 检查 Node.js
if ! command -v node &> /dev/null; then
  echo "❌ 未检测到 Node.js，请先安装 Node.js 20+"
  echo "   Ubuntu/Debian: curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && apt-get install -y nodejs"
  echo "   CentOS/RHEL:   curl -fsSL https://rpm.nodesource.com/setup_20.x | bash - && yum install -y nodejs"
  exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
  echo "❌ Node.js 版本需要 18+，当前版本: $(node -v)"
  exit 1
fi
echo "✅ Node.js $(node -v)"

# 检查 MySQL（可选）
if command -v mysql &> /dev/null; then
  echo "✅ MySQL 已安装"
  MYSQL_AVAILABLE=true
else
  echo "⚠️  未检测到 MySQL，将使用 SQLite（仅推荐开发环境）"
  MYSQL_AVAILABLE=false
fi

# 创建必要目录
echo "📁 创建目录..."
mkdir -p data uploads plugins templates logs config

# 复制环境配置
if [ ! -f .env ]; then
  echo "📝 生成环境配置..."
  cp .env.example .env

  # 生成随机密钥
  if command -v openssl &> /dev/null; then
    JWT_KEY=$(openssl rand -hex 32)
    ENC_KEY=$(openssl rand -hex 32)
  else
    JWT_KEY=$(head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n')
    ENC_KEY=$(head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n')
  fi

  sed -i "s/change-me-to-a-random-string/$JWT_KEY/" .env
  # ENCRYPTION_KEY 是第二处
  sed -i "0,/change-me-to-a-random-string/{s/change-me-to-a-random-string/$ENC_KEY/}" .env

  # MySQL 配置
  if [ "$MYSQL_AVAILABLE" = true ]; then
    echo ""
    echo "📊 数据库配置"
    echo "默认使用 MySQL，如需使用 SQLite 请手动编辑 .env"
    read -p "MySQL 用户名 [root]: " DB_USER
    DB_USER=${DB_USER:-root}
    read -sp "MySQL 密码: " DB_PASS
    echo ""
    read -p "MySQL 主机 [localhost]: " DB_HOST
    DB_HOST=${DB_HOST:-localhost}
    read -p "MySQL 端口 [3306]: " DB_PORT
    DB_PORT=${DB_PORT:-3306}
    read -p "数据库名 [webbuilder]: " DB_NAME
    DB_NAME=${DB_NAME:-webbuilder}

    DATABASE_URL="mysql://${DB_USER}:${DB_PASS}@${DB_HOST}:${DB_PORT}/${DB_NAME}?charset=utf8mb4"
    sed -i "s|mysql://root:password@localhost:3306/webbuilder?charset=utf8mb4|${DATABASE_URL}|" .env
  fi

  echo "   .env 已生成"
fi

# 安装依赖
echo "📦 安装依赖..."
npm install --production

# 数据库初始化
echo "🗄️  初始化数据库..."
npx prisma generate
npx prisma db push --skip-generate

# 种子数据
if [ -f src/database/seed.js ]; then
  echo "🌱 写入初始数据..."
  node src/database/seed.js 2>/dev/null || true
fi

echo ""
echo "====================================="
echo "✅ 安装完成！"
echo ""
echo "启动命令："
echo "  npm run dev     # 开发模式"
echo "  npm start       # 生产模式"
echo ""
echo "访问地址："
echo "  前台: http://localhost:3000"
echo "  后台: http://localhost:3000/admin"
echo ""
echo "首次访问会进入安装向导，设置管理员账号"
echo "⚠️  生产环境请务必修改默认密码！"
echo "====================================="
