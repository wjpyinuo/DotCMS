/**
 * 共享 Zod Schema — 前后端统一校验
 */
import { z } from 'zod'

// ========== 用户 ==========
export const loginSchema = z.object({
  username: z.string().min(3).max(50),
  password: z.string().min(6).max(128),
})

export const registerSchema = z.object({
  username: z.string().min(3).max(50).regex(/^[a-zA-Z0-9_]+$/),
  password: z.string().min(8).max(128),
  nickname: z.string().min(1).max(50),
  email: z.string().email().optional(),
  phone: z.string().regex(/^1[3-9]\d{9}$/).optional(),
})

// ========== 文章 ==========
export const createArticleSchema = z.object({
  title: z.string().min(1).max(200),
  slug: z.string().min(1).max(200).regex(/^[a-z0-9-]+$/).optional(),
  excerpt: z.string().max(500).optional(),
  content: z.string().min(1),
  cover: z.string().url().optional().or(z.literal('')),
  categoryId: z.string().uuid().optional(),
  status: z.coerce.number().int().min(0).max(1).default(0),
  isTop: z.boolean().default(false),
  isRecommend: z.boolean().default(false),
  seoTitle: z.string().max(100).optional(),
  seoKeywords: z.string().max(200).optional(),
  seoDesc: z.string().max(500).optional(),
  tagIds: z.array(z.string().uuid()).optional(),
})

export const updateArticleSchema = createArticleSchema.partial()

export const articleQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  categoryId: z.string().uuid().optional(),
  status: z.coerce.number().int().min(0).max(1).optional(),
  keyword: z.string().max(100).optional(),
  sortBy: z.enum(['createdAt', 'viewCount', 'publishedAt']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
})

// ========== 分类 ==========
export const createCategorySchema = z.object({
  name: z.string().min(1).max(50),
  slug: z.string().min(1).max(50).regex(/^[a-z0-9-]+$/).optional(),
  parentId: z.string().uuid().nullable().optional(),
  type: z.enum(['article', 'product']).default('article'),
  cover: z.string().url().optional().or(z.literal('')),
  description: z.string().max(500).optional(),
  sortOrder: z.number().int().min(0).default(0),
})

// ========== 页面 ==========
export const createPageSchema = z.object({
  title: z.string().min(1).max(200),
  slug: z.string().min(1).max(200).regex(/^[a-z0-9-]+$/).optional(),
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

export const uuidParamSchema = z.object({
  id: z.string().uuid(),
})
