-- Migration: RANGE PARTITION for high-volume tables
-- Replaces archive tables with native MySQL partitioning
-- Tables: lottery_draws, operation_logs
--
-- ⚠️ 执行前备份数据库！
-- ⚠️ MySQL 8.0+ 要求分区列必须包含在主键/唯一键中

-- ============================================================
-- 1. lottery_draws — 按月分区（RANGE COLUMNS on createdAt）
-- ============================================================

-- Step 1: 创建分区表结构
CREATE TABLE lottery_draws_new (
  id         VARCHAR(26)  NOT NULL,
  activityId VARCHAR(26)  NOT NULL,
  userId     VARCHAR(26)  NOT NULL,
  drawCount  INT          NOT NULL DEFAULT 1,
  prizeId    VARCHAR(26)  NULL,
  prizeName  VARCHAR(100) NOT NULL DEFAULT '',
  isWin      TINYINT(1)   NOT NULL DEFAULT 0,
  ip         VARCHAR(50)  NOT NULL DEFAULT '',
  createdAt  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id, createdAt),
  INDEX idx_ld_activity_user (activityId, userId),
  INDEX idx_ld_user (userId),
  INDEX idx_ld_createdAt (createdAt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
PARTITION BY RANGE COLUMNS (createdAt) (
  PARTITION p2026_01 VALUES LESS THAN ('2026-02-01'),
  PARTITION p2026_02 VALUES LESS THAN ('2026-03-01'),
  PARTITION p2026_03 VALUES LESS THAN ('2026-04-01'),
  PARTITION p2026_04 VALUES LESS THAN ('2026-05-01'),
  PARTITION p2026_05 VALUES LESS THAN ('2026-06-01'),
  PARTITION p2026_06 VALUES LESS THAN ('2026-07-01'),
  PARTITION p2026_07 VALUES LESS THAN ('2026-08-01'),
  PARTITION p2026_08 VALUES LESS THAN ('2026-09-01'),
  PARTITION p2026_09 VALUES LESS THAN ('2026-10-01'),
  PARTITION p2026_10 VALUES LESS THAN ('2026-11-01'),
  PARTITION p2026_11 VALUES LESS THAN ('2026-12-01'),
  PARTITION p2026_12 VALUES LESS THAN ('2027-01-01'),
  PARTITION p_future VALUES LESS THAN (MAXVALUE)
);

-- Step 2: 迁移数据（如有）
-- INSERT INTO lottery_draws_new SELECT * FROM lottery_draws;

-- Step 3: 交换表
-- RENAME TABLE lottery_draws TO lottery_draws_old, lottery_draws_new TO lottery_draws;
-- DROP TABLE lottery_draws_old;

-- Step 4: 归档表可保留用于长期归档，或删除
-- DROP TABLE IF EXISTS lottery_draws_archive;

-- ============================================================
-- 2. operation_logs — 按月分区
-- ============================================================

CREATE TABLE operation_logs_new (
  id        VARCHAR(26)  NOT NULL,
  userId    VARCHAR(26)  NULL,
  module    VARCHAR(50)  NOT NULL,
  action    VARCHAR(50)  NOT NULL,
  detail    TEXT         NOT NULL,
  ip        VARCHAR(50)  NOT NULL DEFAULT '',
  userAgent VARCHAR(500) NOT NULL DEFAULT '',
  createdAt DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id, createdAt),
  INDEX idx_ol_user (userId),
  INDEX idx_ol_module (module),
  INDEX idx_ol_createdAt (createdAt),
  INDEX idx_ol_module_created (module, createdAt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
PARTITION BY RANGE COLUMNS (createdAt) (
  PARTITION p2026_01 VALUES LESS THAN ('2026-02-01'),
  PARTITION p2026_02 VALUES LESS THAN ('2026-03-01'),
  PARTITION p2026_03 VALUES LESS THAN ('2026-04-01'),
  PARTITION p2026_04 VALUES LESS THAN ('2026-05-01'),
  PARTITION p2026_05 VALUES LESS THAN ('2026-06-01'),
  PARTITION p2026_06 VALUES LESS THAN ('2026-07-01'),
  PARTITION p2026_07 VALUES LESS THAN ('2026-08-01'),
  PARTITION p2026_08 VALUES LESS THAN ('2026-09-01'),
  PARTITION p2026_09 VALUES LESS THAN ('2026-10-01'),
  PARTITION p2026_10 VALUES LESS THAN ('2026-11-01'),
  PARTITION p2026_11 VALUES LESS THAN ('2026-12-01'),
  PARTITION p2026_12 VALUES LESS THAN ('2027-01-01'),
  PARTITION p_future VALUES LESS THAN (MAXVALUE)
);

-- INSERT INTO operation_logs_new SELECT * FROM operation_logs;
-- RENAME TABLE operation_logs TO operation_logs_old, operation_logs_new TO operation_logs;
-- DROP TABLE operation_logs_old;
-- DROP TABLE IF EXISTS operation_logs_archive;

-- ============================================================
-- 3. 自动添加分区（定时任务脚本）
-- ============================================================

-- scripts/add-partition.sql — 每月 25 日前执行，添加下月分区
-- CALL add_monthly_partition('lottery_draws', '2027-01');
-- CALL add_monthly_partition('operation_logs', '2027-01');

-- 存储过程：自动添加月分区
DELIMITER //
CREATE PROCEDURE IF NOT EXISTS add_monthly_partition(
  IN table_name VARCHAR(64),
  IN partition_date VARCHAR(10)  -- 'YYYY-MM'
)
BEGIN
  SET @next_date = DATE_ADD(LAST_DAY(STR_TO_DATE(CONCAT(partition_date, '-01'), '%Y-%m-%d')), INTERVAL 1 DAY);
  SET @partition_name = CONCAT('p_', REPLACE(partition_date, '-', '_'));
  SET @sql = CONCAT(
    'ALTER TABLE ', table_name,
    ' REORGANIZE PARTITION p_future INTO (',
    'PARTITION ', @partition_name, ' VALUES LESS THAN (''', @next_date, '''),',
    'PARTITION p_future VALUES LESS THAN (MAXVALUE))'
  );
  PREPARE stmt FROM @sql;
  EXECUTE stmt;
  DEALLOCATE PREPARE stmt;
END //
DELIMITER ;
