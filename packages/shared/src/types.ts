/**
 * DotCMS V3 — 共享类型定义
 * 前后端共用，一处修改，两端同步
 */

export interface ApiResponse<T = unknown> {
  code: number
  message: string
  data: T
}

export interface Pagination {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface PaginatedResponse<T> {
  items: T[]
  pagination: Pagination
}

export interface User {
  id: string
  username: string
  nickname: string
  email: string
  phone: string
  avatar: string
  roleId: string
  status: 0 | 1
  createdAt: string
  updatedAt: string
}

export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse {
  user: User
}

export interface Article {
  id: string
  title: string
  slug: string
  excerpt: string
  content: string
  cover: string
  categoryId: string
  authorId: string
  status: 0 | 1
  isTop: boolean
  isRecommend: boolean
  viewCount: number
  seoTitle: string
  seoKeywords: string
  seoDesc: string
  publishedAt: string | null
  createdAt: string
  updatedAt: string
  category?: Category
  author?: Pick<User, 'id' | 'nickname' | 'avatar'>
  tags?: Tag[]
}

export interface CreateArticleDto {
  title: string
  slug?: string
  excerpt?: string
  content: string
  cover?: string
  categoryId?: string
  status?: 0 | 1
  isTop?: boolean
  isRecommend?: boolean
  seoTitle?: string
  seoKeywords?: string
  seoDesc?: string
  tagIds?: string[]
}

export type UpdateArticleDto = Partial<CreateArticleDto>

export interface Category {
  id: string
  name: string
  slug: string
  parentId: string | null
  type: 'article' | 'product'
  cover: string
  description: string
  sortOrder: number
  seoTitle: string
  seoKeywords: string
  seoDesc: string
  children?: Category[]
}

export interface Tag {
  id: string
  name: string
  slug: string
  color: string
}

export interface Page {
  id: string
  title: string
  slug: string
  content: string
  cover: string
  status: 0 | 1
  isHome: boolean
  seoTitle: string
  seoKeywords: string
  seoDesc: string
  createdAt: string
  updatedAt: string
}

export interface ProductSku {
  id: string
  articleId: string
  name: string
  price: number
  stock: number
  attrs: Record<string, string>
  isActive: boolean
}

export interface MemberDashboard {
  totalPoints: number
  level: number
  levelName: string
  favorites: number
  unreadMessages: number
  lastCheckin: string | null
  checkedToday: boolean
}

export interface Media {
  id: string
  filename: string
  originalName: string
  mimeType: string
  size: number
  url: string
  width: number | null
  height: number | null
  uploaderId: string
  createdAt: string
}

export interface DashboardOverview {
  articles: number
  products: number
  members: number
  inquiries: number
  todayViews: number
  todayRegister: number
}

export interface TrendData {
  date: string
  views: number
  articles: number
  members: number
}

// 插件系统类型
export type {
  PluginLogger,
  HookHandler,
  PluginContext,
  PluginHealthStatus,
  PluginManifest,
  DotPlugin,
} from './plugin-types'
