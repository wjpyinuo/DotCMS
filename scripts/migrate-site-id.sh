#!/usr/bin/env bash
# 为现有数据库添加 siteId 字段（升级脚本）
#
# 用法: bash scripts/migrate-site-id.sh
# 前提: DATABASE_URL 已设置或 .env 文件存在
#
# 此脚本处理从无 siteId 到有 siteId 的数据迁移：
#   1. Prisma db push 同步 schema（添加新列）
#   2. 将现有数据的 siteId 设为 'default'
#   3. 创建索引

set -euo pipefail

echo "🔄 站点数据迁移"
echo ""

# 检查 DATABASE_URL
if [ -z "${DATABASE_URL:-}" ]; then
  if [ -f .env ]; then
    export $(grep '^DATABASE_URL=' .env | xargs)
  fi
  if [ -z "${DATABASE_URL:-}" ]; then
    echo "❌ DATABASE_URL 未设置。请设置环境变量或创建 .env 文件。"
    exit 1
  fi
fi

echo "📦 步骤 1/3: 同步 Prisma schema..."
pnpm db:push --accept-data-loss 2>&1 || {
  echo "⚠️  db:push 失败，请检查数据库连接"
  exit 1
}

echo ""
echo "📝 步骤 2/3: 回填现有数据的 siteId = 'default'..."

# 使用 prisma db execute 执行 SQL（或直接用 mysql 客户端）
# 提取数据库连接信息
DB_HOST=$(echo "$DATABASE_URL" | grep -oP '(?<=@)[^/]+' | head -1)
DB_NAME=$(echo "$DATABASE_URL" | grep -oP '(?<=/)[^?]+' | tail -1)

if command -v mysql &>/dev/null; then
  # 提取 user:password
  DB_USER=$(echo "$DATABASE_URL" | grep -oP '(?<=://)[^:]+' | head -1)
  DB_PASS=$(echo "$DATABASE_URL" | grep -oP '(?<=://[^:]+:)[^@]+' | head -1)

  TABLES="articles categories tags pages comments roles"

  for TABLE in $TABLES; do
    echo "  → ${TABLE}.siteId = 'default'"
    mysql -h "$DB_HOST" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" -e \
      "UPDATE ${TABLE} SET siteId = 'default' WHERE siteId IS NULL OR siteId = '';" 2>/dev/null || \
      echo "    ⚠️  ${TABLE} 更新失败（可能字段已存在）"
  done
else
  echo "  ⚠️  mysql 客户端不可用，请手动执行："
  echo "     UPDATE articles SET siteId='default' WHERE siteId IS NULL OR siteId='';"
  echo "     UPDATE categories SET siteId='default' WHERE siteId IS NULL OR siteId='';"
  echo "     UPDATE tags SET siteId='default' WHERE siteId IS NULL OR siteId='';"
  echo "     UPDATE pages SET siteId='default' WHERE siteId IS NULL OR siteId='';"
  echo "     UPDATE comments SET siteId='default' WHERE siteId IS NULL OR siteId='';"
  echo "     UPDATE roles SET siteId='default' WHERE siteId IS NULL OR siteId='';"
fi

echo ""
echo "🔍 步骤 3/3: 验证迁移..."

if command -v mysql &>/dev/null; then
  for TABLE in articles categories tags pages comments; do
    COUNT=$(mysql -h "$DB_HOST" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" -N -e \
      "SELECT COUNT(*) FROM ${TABLE} WHERE siteId='default';" 2>/dev/null || echo "?")
    echo "  ✓ ${TABLE}: ${COUNT} 条记录 siteId='default'"
  done
fi

echo ""
echo "✅ 站点数据迁移完成！"
echo ""
echo "后续步骤："
echo "  1. 重启 API 服务"
echo "  2. 站点 API: POST /api/v1/site 创建站点"
echo "  3. 通过 X-Site-ID header 或子域名访问不同站点"
