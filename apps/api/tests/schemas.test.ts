/**
 * 共享 Zod Schema — 全面校验测试
 */
import { describe, it, expect } from "vitest"
import {
  loginSchema,
  registerSchema,
  createArticleSchema,
  updateArticleSchema,
  articleQuerySchema,
  createCategorySchema,
  createPageSchema,
  paginationSchema,
  uuidParamSchema,
} from "../../../packages/shared/src/schemas"

// ========== 登录 Schema ==========
describe("loginSchema", () => {
  it("应接受有效登录数据", () => {
    const result = loginSchema.safeParse({ username: "admin", password: "password123" })
    expect(result.success).toBe(true)
  })

  it("应拒绝空用户名", () => {
    const result = loginSchema.safeParse({ username: "", password: "password123" })
    expect(result.success).toBe(false)
  })

  it("应拒绝过短用户名（<3）", () => {
    const result = loginSchema.safeParse({ username: "ab", password: "password123" })
    expect(result.success).toBe(false)
  })

  it("应拒绝过长用户名（>50）", () => {
    const result = loginSchema.safeParse({ username: "a".repeat(51), password: "password123" })
    expect(result.success).toBe(false)
  })

  it("应拒绝过短密码（<6）", () => {
    const result = loginSchema.safeParse({ username: "admin", password: "12345" })
    expect(result.success).toBe(false)
  })

  it("应拒绝缺少字段", () => {
    expect(loginSchema.safeParse({ username: "admin" }).success).toBe(false)
    expect(loginSchema.safeParse({ password: "pass" }).success).toBe(false)
    expect(loginSchema.safeParse({}).success).toBe(false)
  })
})

// ========== 注册 Schema ==========
describe("registerSchema", () => {
  const validRegister = {
    username: "testuser",
    password: "StrongPass1!",
    nickname: "Test User",
  }

  it("应接受最小有效注册数据", () => {
    const result = registerSchema.safeParse(validRegister)
    expect(result.success).toBe(true)
  })

  it("应接受可选 email 和 phone", () => {
    const result = registerSchema.safeParse({
      ...validRegister,
      email: "test@example.com",
      phone: "13800138000",
    })
    expect(result.success).toBe(true)
  })

  it("应拒绝含特殊字符的用户名", () => {
    const result = registerSchema.safeParse({ ...validRegister, username: "user@name" })
    expect(result.success).toBe(false)
  })

  it("应拒绝中文用户名", () => {
    const result = registerSchema.safeParse({ ...validRegister, username: "用户名" })
    expect(result.success).toBe(false)
  })

  it("应拒绝无效邮箱格式", () => {
    const result = registerSchema.safeParse({ ...validRegister, email: "not-an-email" })
    expect(result.success).toBe(false)
  })

  it("应拒绝无效手机号", () => {
    const result = registerSchema.safeParse({ ...validRegister, phone: "1234567890" })
    expect(result.success).toBe(false)
  })

  it("应拒绝过短密码（<8）", () => {
    const result = registerSchema.safeParse({ ...validRegister, password: "Short1!" })
    expect(result.success).toBe(false)
  })

  it("应拒绝过长昵称（>50）", () => {
    const result = registerSchema.safeParse({ ...validRegister, nickname: "N".repeat(51) })
    expect(result.success).toBe(false)
  })
})

// ========== 文章创建 Schema ==========
describe("createArticleSchema", () => {
  const validArticle = {
    title: "Test Article",
    content: "<p>Article content here</p>",
  }

  it("应接受最小有效文章", () => {
    const result = createArticleSchema.safeParse(validArticle)
    expect(result.success).toBe(true)
  })

  it("应设置默认值", () => {
    const result = createArticleSchema.safeParse(validArticle)
    if (result.success) {
      expect(result.data.status).toBe(0)
      expect(result.data.isTop).toBe(false)
      expect(result.data.isRecommend).toBe(false)
    }
  })

  it("应接受完整文章数据", () => {
    const result = createArticleSchema.safeParse({
      ...validArticle,
      slug: "test-article",
      excerpt: "A test article excerpt",
      cover: "https://example.com/image.jpg",
      categoryId: "550e8400-e29b-41d4-a716-446655440000",
      status: 1,
      isTop: true,
      isRecommend: true,
      seoTitle: "SEO Title",
      seoKeywords: "keyword1, keyword2",
      seoDesc: "SEO description",
      tagIds: ["550e8400-e29b-41d4-a716-446655440001"],
    })
    expect(result.success).toBe(true)
  })

  it("应拒绝空标题", () => {
    const result = createArticleSchema.safeParse({ ...validArticle, title: "" })
    expect(result.success).toBe(false)
  })

  it("应拒绝空内容", () => {
    const result = createArticleSchema.safeParse({ title: "Title", content: "" })
    expect(result.success).toBe(false)
  })

  it("应拒绝过长标题（>200）", () => {
    const result = createArticleSchema.safeParse({ ...validArticle, title: "T".repeat(201) })
    expect(result.success).toBe(false)
  })

  it("应拒绝无效 slug 格式", () => {
    const result = createArticleSchema.safeParse({ ...validArticle, slug: "Invalid Slug!" })
    expect(result.success).toBe(false)
  })

  it("应接受有效 slug 格式", () => {
    const result = createArticleSchema.safeParse({ ...validArticle, slug: "valid-slug-123" })
    expect(result.success).toBe(true)
  })

  it("应拒绝无效 UUID 的 categoryId", () => {
    const result = createArticleSchema.safeParse({ ...validArticle, categoryId: "not-a-uuid" })
    expect(result.success).toBe(false)
  })

  it("应拒绝无效状态值", () => {
    const result = createArticleSchema.safeParse({ ...validArticle, status: 2 })
    expect(result.success).toBe(false)
  })

  it("应拒绝无效封面 URL", () => {
    const result = createArticleSchema.safeParse({ ...validArticle, cover: "not-a-url" })
    expect(result.success).toBe(false)
  })

  it("应接受空字符串封面（清空封面）", () => {
    const result = createArticleSchema.safeParse({ ...validArticle, cover: "" })
    expect(result.success).toBe(true)
  })
})

// ========== 文章更新 Schema ==========
describe("updateArticleSchema", () => {
  it("应接受部分更新（所有字段可选）", () => {
    const result = updateArticleSchema.safeParse({ title: "Updated Title" })
    expect(result.success).toBe(true)
  })

  it("应接受空对象（不更新任何字段）", () => {
    const result = updateArticleSchema.safeParse({})
    expect(result.success).toBe(true)
  })

  it("应拒绝无效的嵌套字段", () => {
    const result = updateArticleSchema.safeParse({ title: "" })
    expect(result.success).toBe(false)
  })
})

// ========== 文章查询 Schema ==========
describe("articleQuerySchema", () => {
  it("应设置默认分页值", () => {
    const result = articleQuerySchema.safeParse({})
    if (result.success) {
      expect(result.data.page).toBe(1)
      expect(result.data.pageSize).toBe(20)
      expect(result.data.sortBy).toBe("createdAt")
      expect(result.data.sortOrder).toBe("desc")
    }
  })

  it("应接受有效查询参数", () => {
    const result = articleQuerySchema.safeParse({
      page: "2",
      pageSize: "10",
      keyword: "test",
      sortBy: "viewCount",
      sortOrder: "asc",
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.page).toBe(2)
      expect(result.data.pageSize).toBe(10)
    }
  })

  it("应拒绝过大的 pageSize（>100）", () => {
    const result = articleQuerySchema.safeParse({ pageSize: "101" })
    expect(result.success).toBe(false)
  })

  it("应拒绝无效的 sortBy", () => {
    const result = articleQuerySchema.safeParse({ sortBy: "invalid" })
    expect(result.success).toBe(false)
  })

  it("应拒绝 0 页", () => {
    const result = articleQuerySchema.safeParse({ page: "0" })
    expect(result.success).toBe(false)
  })

  it("应拒绝负数页", () => {
    const result = articleQuerySchema.safeParse({ page: "-1" })
    expect(result.success).toBe(false)
  })
})

// ========== 分类 Schema ==========
describe("createCategorySchema", () => {
  it("应接受最小有效分类", () => {
    const result = createCategorySchema.safeParse({ name: "Tech" })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.type).toBe("article")
      expect(result.data.sortOrder).toBe(0)
    }
  })

  it("应接受完整分类数据", () => {
    const result = createCategorySchema.safeParse({
      name: "Technology",
      slug: "technology",
      parentId: null,
      type: "product",
      cover: "https://example.com/cat.jpg",
      description: "Tech articles",
      sortOrder: 5,
    })
    expect(result.success).toBe(true)
  })

  it("应拒绝空名称", () => {
    const result = createCategorySchema.safeParse({ name: "" })
    expect(result.success).toBe(false)
  })

  it("应拒绝无效分类类型", () => {
    const result = createCategorySchema.safeParse({ name: "Test", type: "invalid" })
    expect(result.success).toBe(false)
  })

  it("应拒绝负数排序", () => {
    const result = createCategorySchema.safeParse({ name: "Test", sortOrder: -1 })
    expect(result.success).toBe(false)
  })
})

// ========== 页面 Schema ==========
describe("createPageSchema", () => {
  it("应接受有效页面", () => {
    const result = createPageSchema.safeParse({
      title: "About Us",
      content: "<p>About page content</p>",
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.status).toBe(0)
      expect(result.data.isHome).toBe(false)
    }
  })

  it("应拒绝空标题", () => {
    const result = createPageSchema.safeParse({ title: "", content: "content" })
    expect(result.success).toBe(false)
  })

  it("应拒绝空内容", () => {
    const result = createPageSchema.safeParse({ title: "Title", content: "" })
    expect(result.success).toBe(false)
  })
})

// ========== 通用 Schema ==========
describe("paginationSchema", () => {
  it("应设置默认值", () => {
    const result = paginationSchema.safeParse({})
    if (result.success) {
      expect(result.data.page).toBe(1)
      expect(result.data.pageSize).toBe(10)
    }
  })

  it("应强制转换字符串为数字", () => {
    const result = paginationSchema.safeParse({ page: "3", pageSize: "25" })
    if (result.success) {
      expect(result.data.page).toBe(3)
      expect(result.data.pageSize).toBe(25)
    }
  })
})

describe("uuidParamSchema", () => {
  it("应接受有效 UUID", () => {
    const result = uuidParamSchema.safeParse({ id: "550e8400-e29b-41d4-a716-446655440000" })
    expect(result.success).toBe(true)
  })

  it("应拒绝无效 UUID", () => {
    expect(uuidParamSchema.safeParse({ id: "not-a-uuid" }).success).toBe(false)
    expect(uuidParamSchema.safeParse({ id: "" }).success).toBe(false)
    expect(uuidParamSchema.safeParse({ id: "12345" }).success).toBe(false)
  })
})

