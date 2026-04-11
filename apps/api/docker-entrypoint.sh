#!/bin/sh
# Docker secrets → 环境变量 入口脚本
# 读取 /run/secrets/ 下的文件内容，注入为环境变量，然后启动 node。
# 无 secrets 文件时跳过（开发模式直接用 .env）。
set -e

# 读取 Docker secrets（文件内容 → 环境变量）
if [ -f /run/secrets/mysql_password ]; then
  export MYSQL_PASSWORD=$(cat /run/secrets/mysql_password)
fi
if [ -f /run/secrets/redis_password ]; then
  export REDIS_PASSWORD=$(cat /run/secrets/redis_password)
fi
if [ -f /run/secrets/jwt_secret ]; then
  export JWT_SECRET=$(cat /run/secrets/jwt_secret)
fi

# 用 secrets 拼接 DATABASE_URL（覆盖 .env 中的占位值）
if [ -n "$MYSQL_PASSWORD" ]; then
  DB_HOST="${DB_HOST:-db}"
  DB_PORT="${DB_PORT:-3306}"
  DB_NAME="${DB_NAME:-cms}"
  DB_USER="${DB_USER:-dotcms}"
  DB_POOL="${DB_POOL_SIZE:-10}"
  DB_TIMEOUT="${DB_POOL_TIMEOUT:-10}"
  export DATABASE_URL="mysql://${DB_USER}:${MYSQL_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_NAME}?charset=utf8mb4&connection_limit=${DB_POOL}&pool_timeout=${DB_TIMEOUT}"
fi

# 用 secrets 拼接 REDIS_URL
if [ -n "$REDIS_PASSWORD" ]; then
  REDIS_HOST="${REDIS_HOST:-redis}"
  REDIS_PORT="${REDIS_PORT:-6379}"
  REDIS_DB="${REDIS_DB:-0}"
  export REDIS_URL="redis://:${REDIS_PASSWORD}@${REDIS_HOST}:${REDIS_PORT}/${REDIS_DB}"
fi

exec node "$@"
