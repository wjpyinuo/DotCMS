-- ulid-verify.sql — ULID 共存期数据完整性验证
--
-- 用途：部署后定期运行，确认 VARCHAR(36) 列中 UUID 和 ULID 共存无异常
-- 执行: mysql -u dotcms -p cms < scripts/ulid-verify.sql

-- 1. 检查超长 ID（> 26 字符 = 旧 UUID，应有）
SELECT '超长 ID (>26 chars, 旧 UUID)' AS check_name, TABLE_NAME, COLUMN_NAME, COUNT(*) AS cnt
FROM information_schema.COLUMNS c
JOIN (
  -- 这里需要逐表检查，示例：
  SELECT 'users' AS tbl, 'id' AS col
  UNION ALL SELECT 'users', 'id'
  UNION ALL SELECT 'pages', 'id'
  UNION ALL SELECT 'articles', 'id'
  UNION ALL SELECT 'categories', 'id'
  UNION ALL SELECT 'product_skus', 'id'
  UNION ALL SELECT 'media', 'id'
  UNION ALL SELECT 'forms', 'id'
  UNION ALL SELECT 'lottery_activities', 'id'
  -- 添加其他表...
) tables ON c.TABLE_NAME = tables.tbl AND c.COLUMN_NAME = tables.col
WHERE c.TABLE_SCHEMA = DATABASE()
  AND c.CHARACTER_MAXIMUM_LENGTH = 36
GROUP BY TABLE_NAME, COLUMN_NAME;

-- 2. 检查空 ID
SELECT '空 ID' AS issue, TABLE_NAME, COLUMN_NAME
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND COLUMN_NAME = 'id'
  AND IS_NULLABLE = 'NO';

-- 3. 检查 FK 引用完整性（示例：pages.categoryId -> categories.id）
SELECT '孤立 FK: pages.categoryId' AS issue, p.id AS page_id, p.categoryId
FROM pages p
LEFT JOIN categories c ON p.categoryId = c.id
WHERE p.categoryId IS NOT NULL AND c.id IS NULL
LIMIT 10;

SELECT '孤立 FK: articles.authorId' AS issue, a.id AS article_id, a.authorId
FROM articles a
LEFT JOIN users u ON a.authorId = u.id
WHERE a.authorId IS NOT NULL AND u.id IS NULL
LIMIT 10;

-- 4. ID 格式分布统计
SELECT
  'ID 格式分布' AS check_name,
  SUM(CASE WHEN LENGTH(id) = 26 THEN 1 ELSE 0 END) AS ulid_count,
  SUM(CASE WHEN LENGTH(id) = 36 THEN 1 ELSE 0 END) AS uuid_count,
  SUM(CASE WHEN LENGTH(id) NOT IN (26, 36) THEN 1 ELSE 0 END) AS other_count,
  COUNT(*) AS total
FROM users;

-- 5. VARCHAR(36) 列清单（Phase 2 缩短用）
SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND COLUMN_TYPE = 'varchar(36)'
ORDER BY TABLE_NAME, COLUMN_NAME;
