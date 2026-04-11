#!/bin/sh
# Docker secrets → Redis 密码
# 从 /run/secrets/ 读取密码，注入到 redis-server 命令行参数。
set -e

REDIS_PASS=""
if [ -f /run/secrets/redis_password ]; then
  REDIS_PASS=$(cat /run/secrets/redis_password)
  export REDISCLI_AUTH="$REDIS_PASS"
fi

# 如果有密码，追加到参数
if [ -n "$REDIS_PASS" ]; then
  exec redis-server "$@" --requirepass "$REDIS_PASS"
else
  exec redis-server "$@"
fi
