#!/bin/bash
# 奇点全站 - 一键安装脚本
set -e

echo "🏗️  奇点全站 WebBuilder CMS 安装向导"
echo "====================================="

# 检查 Node.js
if ! command -v node &> /dev/null; then
  echo "❌ 未检测到 Node.js，请先安装 Node.js 20+"
  echo "   安装命令: curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && apt-get install -y nodejs"
  exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
  echo "❌ Node.js 版本需要 18+，当前版本: $(node -v)"
  exit 1
fi

echo "✅ Node.js $(node -v)"

# 创建必要目录
echo "📁 创建目录..."
mkdir -p data uploads plugins templates

# 复制环境配置
if [ ! -f .env ]; then
  echo "📝 生成环境配置..."
  cp .env.example .env
  # 生成随机 JWT 密钥
  JWT_KEY=$(openssl rand -hex 32 2>/dev/null || head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n')
  sed -i "s/your-super-secret-key-change-this/$JWT_KEY/" .env
  echo "   .env 已生成（JWT 密钥已随机生成）"
fi

# 安装依赖
echo "📦 安装依赖..."
npm install --production

# 数据库初始化
echo "🗄️  初始化数据库..."
npx prisma generate --schema=src/database/prisma/schema.prisma
npx prisma db push --schema=src/database/prisma/schema.prisma --skip-generate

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
echo "====================================="
