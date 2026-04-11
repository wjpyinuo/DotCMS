-- ULID 迁移脚本: UUID VARCHAR(36) → ULID VARCHAR(26)
--
-- ⚠️ 执行前务必备份数据库！
-- ⚠️ 建议先在 staging 环境验证！
--
-- 策略：
--   1. 检查现有数据是否有超长 ID
--   2. 逐表修改列类型
--   3. FK 列同步修改
--
-- 前提：现有 UUID 格式为 xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx (36 chars)
-- ULID 格式为 26 chars。UUID 无法直接转 ULID，但 VARCHAR(26) 可以存 UUID 的
-- 无连字符版本 (32 chars) 或截断版本。更安全的方案是双写过渡期。
--
-- 推荐方案：
--   Phase 1: 保持 VARCHAR(36)，新记录用 ULID (26 chars)，老记录 UUID 共存
--   Phase 2: 数据迁移后，ALTER TABLE 缩短列

-- ========== Phase 1: 共存期（无需改列类型，新代码已兼容）==========
-- 无需执行任何 SQL。新记录用 26 字符 ULID，老记录保持 36 字符 UUID。
-- VARCHAR(36) 可以存 26 字符的 ULID。

-- ========== Phase 2: 清理期（数据全部迁移后执行）==========
-- 生成 ALTER TABLE 语句：
SELECT CONCAT(
  'ALTER TABLE ', TABLE_NAME,
  ' MODIFY COLUMN ', COLUMN_NAME,
  ' VARCHAR(26) NOT NULL',
  IF(COLUMN_DEFAULT IS NOT NULL, CONCAT(' DEFAULT ', COLUMN_DEFAULT), ''),
  ';'
) AS migration_sql
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND COLUMN_TYPE = 'varchar(36)'
  AND DATA_TYPE = 'varchar'
ORDER BY TABLE_NAME, COLUMN_NAME;
