-- Migration: schema_hardening
-- Generated: 2026-04-12
-- Changes: soft-delete, archive tables, ULID, indexes

-- ============================================================
-- 1. SOFT-DELETE: Add deletedAt to 13 entities
-- ============================================================

-- content
ALTER TABLE categories ADD COLUMN deletedAt DATETIME(3) NULL;
ALTER TABLE categories ADD INDEX idx_categories_deletedAt (deletedAt);

ALTER TABLE pages ADD COLUMN deletedAt DATETIME(3) NULL;
ALTER TABLE pages ADD INDEX idx_pages_deletedAt (deletedAt);

ALTER TABLE comments ADD COLUMN deletedAt DATETIME(3) NULL;
ALTER TABLE comments ADD INDEX idx_comments_deletedAt (deletedAt);

-- commerce
ALTER TABLE product_skus ADD COLUMN deletedAt DATETIME(3) NULL;
ALTER TABLE product_skus ADD INDEX idx_product_skus_deletedAt (deletedAt);

ALTER TABLE inquiries ADD COLUMN deletedAt DATETIME(3) NULL;
ALTER TABLE inquiries ADD INDEX idx_inquiries_deletedAt (deletedAt);

ALTER TABLE lottery_activities ADD COLUMN deletedAt DATETIME(3) NULL;
ALTER TABLE lottery_activities ADD INDEX idx_lottery_activities_deletedAt (deletedAt);

-- system
ALTER TABLE media ADD COLUMN deletedAt DATETIME(3) NULL;
ALTER TABLE media ADD INDEX idx_media_deletedAt (deletedAt);

ALTER TABLE navigations ADD COLUMN deletedAt DATETIME(3) NULL;
ALTER TABLE navigations ADD INDEX idx_navigations_deletedAt (deletedAt);

ALTER TABLE links ADD COLUMN deletedAt DATETIME(3) NULL;
ALTER TABLE links ADD INDEX idx_links_deletedAt (deletedAt);

ALTER TABLE forms ADD COLUMN deletedAt DATETIME(3) NULL;
ALTER TABLE forms ADD INDEX idx_forms_deletedAt (deletedAt);

ALTER TABLE content_models ADD COLUMN deletedAt DATETIME(3) NULL;
ALTER TABLE content_models ADD INDEX idx_content_models_deletedAt (deletedAt);

ALTER TABLE webhooks ADD COLUMN deletedAt DATETIME(3) NULL;
ALTER TABLE webhooks ADD INDEX idx_webhooks_deletedAt (deletedAt);

ALTER TABLE customer_service_sessions ADD COLUMN deletedAt DATETIME(3) NULL;
ALTER TABLE customer_service_sessions ADD INDEX idx_cs_sessions_deletedAt (deletedAt);

-- user
ALTER TABLE users ADD COLUMN deletedAt DATETIME(3) NULL;
ALTER TABLE users ADD INDEX idx_users_deletedAt (deletedAt);

-- ============================================================
-- 2. ARCHIVE TABLES
-- ============================================================

CREATE TABLE lottery_draws_archive (
  id         VARCHAR(26)  NOT NULL,
  activityId VARCHAR(26)  NOT NULL,
  userId     VARCHAR(26)  NOT NULL,
  drawCount  INT          NOT NULL DEFAULT 1,
  prizeId    VARCHAR(26)  NULL,
  prizeName  VARCHAR(100) NOT NULL DEFAULT '',
  isWin      TINYINT(1)   NOT NULL DEFAULT 0,
  ip         VARCHAR(50)  NOT NULL DEFAULT '',
  createdAt  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  archivedAt DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  INDEX idx_lda_activity_user (activityId, userId),
  INDEX idx_lda_user (userId),
  INDEX idx_lda_archivedAt (archivedAt)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE operation_logs_archive (
  id        VARCHAR(26)  NOT NULL,
  userId    VARCHAR(26)  NULL,
  module    VARCHAR(50)  NOT NULL,
  action    VARCHAR(50)  NOT NULL,
  detail    TEXT         NOT NULL,
  ip        VARCHAR(50)  NOT NULL DEFAULT '',
  userAgent VARCHAR(500) NOT NULL DEFAULT '',
  createdAt DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  archivedAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  INDEX idx_ola_user (userId),
  INDEX idx_ola_module (module),
  INDEX idx_ola_archivedAt (archivedAt)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ============================================================
-- 3. ULID: Shorten all ID/FK columns from VARCHAR(36) to VARCHAR(26)
--    ⚠️ 现有 UUID 记录需先迁移或保持兼容（26 > 36 不可行，需应用层处理）
--    新记录由 Prisma Extension 自动生成 26 字符 ULID
-- ============================================================

-- 示例（按表逐个执行，先确认无超过 26 字符的数据）:
-- ALTER TABLE articles MODIFY COLUMN id VARCHAR(26) NOT NULL;
-- ALTER TABLE articles MODIFY COLUMN categoryId VARCHAR(26) NULL;
-- ALTER TABLE articles MODIFY COLUMN authorId VARCHAR(26) NOT NULL;
-- ... (共 81 列，建议用脚本批量生成)

-- 安全检查：确认无超长 ID
-- SELECT COUNT(*) FROM articles WHERE LENGTH(id) > 26;
-- 如返回 0，可安全执行 ALTER TABLE

