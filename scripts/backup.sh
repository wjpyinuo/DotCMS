#!/bin/bash
# 奇点全站 - 备份脚本
# 用法: sudo bash scripts/backup.sh
set -e

APP_DIR="/opt/qidian-cms"
BACKUP_ROOT="/opt/qidian-backups"
DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="$BACKUP_ROOT/$DATE"

echo "💾 奇点全站 - 备份"
echo "==================="

mkdir -p "$BACKUP_DIR"

# 备份数据库
echo "📦 备份数据库..."
cp "$APP_DIR/data/"*.db "$BACKUP_DIR/" 2>/dev/null || echo "   ⚠️ 未找到数据库文件"

# 备份配置
echo "⚙️  备份配置..."
cp "$APP_DIR/.env" "$BACKUP_DIR/" 2>/dev/null || true

# 备份上传文件
echo "📁 备份上传文件..."
tar -czf "$BACKUP_DIR/uploads.tar.gz" -C "$APP_DIR" uploads/ 2>/dev/null || true

# 备份模板
echo "🎨 备份模板..."
tar -czf "$BACKUP_DIR/templates.tar.gz" -C "$APP_DIR" templates/ 2>/dev/null || true

# 备份插件
echo "🔌 备份插件..."
tar -czf "$BACKUP_DIR/plugins.tar.gz" -C "$APP_DIR" plugins/ 2>/dev/null || true

# 清理 30 天前的备份
echo "🧹 清理旧备份..."
find "$BACKUP_ROOT" -maxdepth 1 -type d -mtime +30 -exec rm -rf {} \; 2>/dev/null || true

# 统计
SIZE=$(du -sh "$BACKUP_DIR" | awk '{print $1}')
echo ""
echo "==================="
echo "✅ 备份完成！"
echo "   位置: $BACKUP_DIR"
echo "   大小: $SIZE"
echo "==================="
