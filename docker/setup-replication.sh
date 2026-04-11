#!/bin/bash
# MySQL 主从复制初始化脚本
# 在 docker-compose.mysql-ha.yml 中使用

set -e

MASTER_HOST="mysql-master"
SLAVE_HOSTS=("mysql-slave-1" "mysql-slave-2")
REPL_USER="repl"
REPL_PASS="${REPL_PASSWORD:-repl_password_$(openssl rand -hex 12)}"
ROOT_PASS="${MYSQL_ROOT_PASSWORD}"

echo "=== MySQL 主从复制初始化 ==="

# 1. 在 Master 上创建复制用户
echo "Creating replication user on master..."
mysql -h "$MASTER_HOST" -u root -p"$ROOT_PASS" <<EOF
CREATE USER IF NOT EXISTS '${REPL_USER}'@'%' IDENTIFIED WITH mysql_native_password BY '${REPL_PASS}';
GRANT REPLICATION SLAVE ON *.* TO '${REPL_USER}'@'%';
FLUSH PRIVILEGES;
EOF

# 2. 配置每个 Slave 连接 Master (GTID 自动定位)
for SLAVE in "${SLAVE_HOSTS[@]}"; do
  echo "Configuring replication on $SLAVE..."
  mysql -h "$SLAVE" -u root -p"$ROOT_PASS" <<EOF
STOP SLAVE;
CHANGE MASTER TO
  MASTER_HOST='${MASTER_HOST}',
  MASTER_USER='${REPL_USER}',
  MASTER_PASSWORD='${REPL_PASS}',
  MASTER_AUTO_POSITION=1;
START SLAVE;
EOF

  # 验证复制状态
  echo "Checking replication status on $SLAVE..."
  SLAVE_STATUS=$(mysql -h "$SLAVE" -u root -p"$ROOT_PASS" -e "SHOW SLAVE STATUS\G" 2>/dev/null)
  IO_RUNNING=$(echo "$SLAVE_STATUS" | grep "Slave_IO_Running:" | awk '{print $2}')
  SQL_RUNNING=$(echo "$SLAVE_STATUS" | grep "Slave_SQL_Running:" | awk '{print $2}')

  if [ "$IO_RUNNING" = "Yes" ] && [ "$SQL_RUNNING" = "Yes" ]; then
    echo "✅ Replication on $SLAVE: IO=$IO_RUNNING SQL=$SQL_RUNNING"
  else
    echo "❌ Replication on $SLAVE FAILED: IO=$IO_RUNNING SQL=$SQL_RUNNING"
  fi
done

echo "✅ MySQL 主从复制初始化完成"
