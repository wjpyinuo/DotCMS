#!/usr/bin/env bash
# check-deps.sh — 本地/CI 依赖服务就绪检查
# 用法: ./scripts/check-deps.sh
set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
NC='\033[0m'

ok()  { echo -e "  ${GREEN}✓${NC} $1"; }
bad() { echo -e "  ${RED}✗${NC} $1"; FAIL=1; }

FAIL=0
echo "=== 依赖服务检查 ==="

# MySQL
if command -v mysqladmin &>/dev/null; then
  DB_HOST="${DB_HOST:-localhost}"; DB_PORT="${DB_PORT:-3306}"
  if mysqladmin ping -h "$DB_HOST" -P "$DB_PORT" --silent 2>/dev/null; then
    ok "MySQL ($DB_HOST:$DB_PORT) 可达"
  else
    bad "MySQL ($DB_HOST:$DB_PORT) 不可达"
  fi
else
  # Fallback: TCP check
  DB_HOST="${DB_HOST:-localhost}"; DB_PORT="${DB_PORT:-3306}"
  (echo > /dev/tcp/"$DB_HOST"/"$DB_PORT") 2>/dev/null && ok "MySQL ($DB_HOST:$DB_PORT) 端口开放" || bad "MySQL ($DB_HOST:$DB_PORT) 端口不通"
fi

# Redis
REDIS_HOST="${REDIS_HOST:-localhost}"; REDIS_PORT="${REDIS_PORT:-6379}"
if command -v redis-cli &>/dev/null; then
  redis-cli -h "$REDIS_HOST" -p "$REDIS_PORT" ping &>/dev/null \
    && ok "Redis ($REDIS_HOST:$REDIS_PORT) PONG" \
    || bad "Redis ($REDIS_HOST:$REDIS_PORT) 无响应"
else
  (echo > /dev/tcp/"$REDIS_HOST"/"$REDIS_PORT") 2>/dev/null && ok "Redis ($REDIS_HOST:$REDIS_PORT) 端口开放" || bad "Redis ($REDIS_HOST:$REDIS_PORT) 端口不通"
fi

# MeiliSearch
MEILI_URL="${MEILI_URL:-http://localhost:7700}"
if command -v curl &>/dev/null; then
  curl -sf "$MEILI_URL/health" &>/dev/null \
    && ok "MeiliSearch ($MEILI_URL) 健康" \
    || bad "MeiliSearch ($MEILI_URL) 不可达"
else
  ok "MeiliSearch (跳过: 无 curl)"
fi

echo ""
[ "$FAIL" -eq 0 ] && echo -e "${GREEN}全部就绪${NC}" || echo -e "${RED}部分服务不可达${NC}"
exit $FAIL
