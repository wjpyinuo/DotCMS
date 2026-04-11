#!/usr/bin/env bash
# add-partitions.sh — 每月自动添加下月分区
# 用法: ./scripts/add-partitions.sh
# 建议 crontab: 25 0 25 * * /path/to/add-partitions.sh
set -euo pipefail

DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-3306}"
DB_USER="${DB_USER:-dotcms}"
DB_PASS_FILE="${DB_PASS_FILE:-/run/secrets/mysql_password}"
DB_NAME="${DB_NAME:-cms}"

NEXT_MONTH=$(date -d "+1 month" '+%Y-%m' 2>/dev/null || date -v+1m '+%Y-%m')
NEXT_DATE=$(date -d "${NEXT_MONTH}-01 +1 month" '+%Y-%m-%d' 2>/dev/null || date -j -f '%Y-%m-%d' "${NEXT_MONTH}-01" -v+1m '+%Y-%m-%d')
PART_NAME="p_$(echo $NEXT_MONTH | tr '-' '_')"

PASSWORD=""
if [ -f "$DB_PASS_FILE" ]; then
  PASSWORD=$(cat "$DB_PASS_FILE")
fi

for TABLE in lottery_draws operation_logs; do
  echo "Adding partition $PART_NAME to $TABLE (values less than $NEXT_DATE)..."
  mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" ${PASSWORD:+-p"$PASSWORD"} "$DB_NAME" -e "
    ALTER TABLE $TABLE
    REORGANIZE PARTITION p_future INTO (
      PARTITION $PART_NAME VALUES LESS THAN ('$NEXT_DATE'),
      PARTITION p_future VALUES LESS THAN (MAXVALUE)
    );"
  echo "  ✓ $TABLE done"
done

echo "All partitions added for $NEXT_MONTH"
