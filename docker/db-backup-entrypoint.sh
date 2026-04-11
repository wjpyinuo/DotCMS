#!/bin/sh
# Docker secrets → db-backup 环境变量
set -e

if [ -f /run/secrets/mysql_password ]; then
  export MYSQL_PASS=$(cat /run/secrets/mysql_password)
fi

exec /backup.sh "$@"
