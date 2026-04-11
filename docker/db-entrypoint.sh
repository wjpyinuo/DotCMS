#!/bin/bash
# Docker secrets → MySQL 环境变量
# 读取 /run/secrets/ 文件内容，导出为 MYSQL_* 环境变量，然后调用原始 entrypoint。
set -e

if [ -f /run/secrets/mysql_root_password ]; then
  export MYSQL_ROOT_PASSWORD=$(cat /run/secrets/mysql_root_password)
fi
if [ -f /run/secrets/mysql_password ]; then
  export MYSQL_PASSWORD=$(cat /run/secrets/mysql_password)
fi

# 调用 MySQL 官方 entrypoint
exec docker-entrypoint.sh "$@"
