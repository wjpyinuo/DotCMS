#!/bin/bash
# 奇点全站 - 更新脚本
# 用法: sudo bash scripts/update.sh
set -e

APP_DIR="/opt/qidian-cms"

echo "🔄 奇点全站 - 更新"
echo "===================="

if [ ! -d "$APP_DIR" ]; then
  echo "❌ 未找到安装目录 $APP_DIR"
  echo "   请先运行: sudo bash scripts/deploy.sh"
  exit 1
fi

cd "$APP_DIR"

# 备份数据库
echo ""
echo "📦 [1/4] 备份数据..."
BACKUP_DIR="$APP_DIR/backups/$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"
cp -r data/ "$BACKUP_DIR/" 2>/dev/null || true
cp .env "$BACKUP_DIR/" 2>/dev/null || true
echo "   ✅ 备份到 $BACKUP_DIR"

# 拉取代码
echo ""
echo "📥 [2/4] 拉取最新代码..."
git stash 2>/dev/null || true
git pull origin main
echo "   ✅ 代码已更新"

# 安装依赖
echo ""
echo "📦 [3/4] 更新依赖..."
npm install --production > /dev/null 2>&1
npx prisma generate --schema=src/database/prisma/schema.prisma > /dev/null 2>&1
npx prisma db push --schema=src/database/prisma/schema.prisma --skip-generate > /dev/null 2>&1
echo "   ✅ 依赖已更新"

# 重启应用
echo ""
echo "🚀 [4/4] 重启应用..."
pm2 restart qidian-cms
echo "   ✅ 应用已重启"

echo ""
echo "===================="
echo "✅ 更新完成！"
echo "   备份位置: $BACKUP_DIR"
echo "===================="
