/**
 * 共享 Zod Schema — 前后端统一校验
 */
import { z } from 'zod'

// ========== ULID 校验 ==========

/**
 * ULID (Universally Unique Lexicographically Sortable Identifier)
 * 格式：26 字符，Crockford Base32 编码（0-9A-HJKMNP-TV-Z）
 *
 * 项目使用 ULID 替代 UUID（见 uuid_to_ulid 迁移），
 * 所有 ID 字段必须使用此 schema，禁止 z.string().uuid()。
 */
export const ulidSchema = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/, 'ID 格式无效（需要 26 字符的 ULID）')

/** 可选 ULID */
export const optionalUlidSchema = ulidSchema.optional()

/** 可为 null 的 ULID */
export const nullableUlidSchema = ulidSchema.nullable().optional()

// ========== 密码强度 ==========

/**
 * 密码强度校验（S3 安全加固）
 * - 8~128 字符
 * - 至少 1 个大写字母
 * - 至少 1 个小写字母
 * - 至少 1 个数字
 * - 至少 1 个特殊字符（!@#$%^&*()_+\-=\[\]{}|;:,.<>?）
 */
export const passwordSchema = z
  .string()
  .min(8, '密码至少 8 个字符')
  .max(128, '密码最多 128 个字符')
  .regex(/[A-Z]/, '密码需包含至少 1 个大写字母')
  .regex(/[a-z]/, '密码需包含至少 1 个小写字母')
  .regex(/[0-9]/, '密码需包含至少 1 个数字')
  .regex(/[!@#$%^&*()_+\-=[\]{}|;:,.<>?]/, '密码需包含至少 1 个特殊字符')

// ========== 用户 ==========
export const loginSchema = z.object({
  username: z.string().min(3).max(50),
  password: z.string().min(1).max(128), // 登录不强制复杂度
})

export const registerSchema = z.object({
  username: z
    .string()
    .min(3)
    .max(50)
    .regex(/^[a-zA-Z0-9_]+$/),
  password: passwordSchema, // 注册强制密码强度
  nickname: z.string().min(1).max(50),
  email: z.string().email().optional(),
  phone: z
    .string()
    .regex(/^1[3-9]\d{9}$/)
    .optional(),
})

// ========== 文章 ==========
export const createArticleSchema = z.object({
  title: z.string().min(1).max(200),
  slug: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  excerpt: z.string().max(500).optional(),
  content: z.string().min(1),
  cover: z.string().url().optional().or(z.literal('')),
  categoryId: ulidSchema.optional(),
  status: z.coerce.number().int().min(0).max(1).default(0),
  isTop: z.boolean().default(false),
  isRecommend: z.boolean().default(false),
  seoTitle: z.string().max(100).optional(),
  seoKeywords: z.string().max(200).optional(),
  seoDesc: z.string().max(500).optional(),
  tagIds: z.array(ulidSchema).optional(),
})

export const updateArticleSchema = createArticleSchema.partial()

export const articleQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  categoryId: ulidSchema.optional(),
  status: z.coerce.number().int().min(0).max(1).optional(),
  keyword: z.string().max(100).optional(),
  sortBy: z.enum(['createdAt', 'viewCount', 'publishedAt']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
})

// ========== 分类 ==========
export const createCategorySchema = z.object({
  name: z.string().min(1).max(50),
  slug: z
    .string()
    .min(1)
    .max(50)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  parentId: ulidSchema.nullable().optional(),
  type: z.enum(['article', 'product']).default('article'),
  cover: z.string().url().optional().or(z.literal('')),
  description: z.string().max(500).optional(),
  sortOrder: z.number().int().min(0).default(0),
})

// ========== 页面 ==========
export const createPageSchema = z.object({
  title: z.string().min(1).max(200),
  slug: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  content: z.string().min(1),
  cover: z.string().url().optional().or(z.literal('')),
  status: z.coerce.number().int().min(0).max(1).default(0),
  isHome: z.boolean().default(false),
})

// ========== 通用 ==========
export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
})

/** 通用 ID 路由参数（ULID） */
export const idParamSchema = z.object({
  id: ulidSchema,
})

/** @deprecated 请使用 idParamSchema */
export const uuidParamSchema = idParamSchema
