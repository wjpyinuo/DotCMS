/**
 * 共享类型定义 — 结构完整性测试
 *
 * 验证共享类型接口的结构正确性和兼容性
 */
import { describe, it, expect } from "vitest"
import type {
  ApiResponse,
  Pagination,
  PaginatedResponse,
  User,
  LoginResponse,
  Article,
  Category,
  Tag,
  Page,
  ProductSku,
  MemberDashboard,
  Media,
  DashboardOverview,
  TrendData,
} from "../../../packages/shared/src/index"

describe("ApiResponse 类型", () => {
  it("应接受标准成功响应", () => {
    const response: ApiResponse<{ id: string }> = {
      code: 200,
      message: "操作成功",
      data: { id: "123" },
    }
    expect(response.code).toBe(200)
    expect(response.data.id).toBe("123")
  })

  it("应接受 null 数据", () => {
    const response: ApiResponse<null> = {
      code: 200,
      message: "操作成功",
      data: null,
    }
    expect(response.data).toBeNull()
  })
})

describe("Pagination 类型", () => {
  it("应包含所有分页字段", () => {
    const pagination: Pagination = {
      page: 1,
      pageSize: 20,
      total: 100,
      totalPages: 5,
    }
    expect(pagination.page).toBe(1)
    expect(pagination.totalPages).toBe(5)
  })

  it("totalPages 应等于 ceil(total/pageSize)", () => {
    const pagination: Pagination = {
      page: 1,
      pageSize: 10,
      total: 25,
      totalPages: Math.ceil(25 / 10),
    }
    expect(pagination.totalPages).toBe(3)
  })
})

describe("User 类型", () => {
  it("应包含所有必需字段", () => {
    const user: User = {
      id: "uuid-123",
      username: "testuser",
      nickname: "Test User",
      email: "test@example.com",
      phone: "13800138000",
      avatar: "https://example.com/avatar.jpg",
      roleId: "role-uuid",
      status: 1,
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    }
    expect(user.status).toBe(1)
    expect(user.username).toBe("testuser")
  })

  it("status 应只接受 0 或 1", () => {
    // TypeScript 编译时检查，运行时验证值
    const activeUser: User = {
      id: "1", username: "u", nickname: "n", email: "", phone: "",
      avatar: "", roleId: "r", status: 1, createdAt: "", updatedAt: "",
    }
    const inactiveUser: User = {
      id: "2", username: "u2", nickname: "n2", email: "", phone: "",
      avatar: "", roleId: "r", status: 0, createdAt: "", updatedAt: "",
    }
    expect([0, 1]).toContain(activeUser.status)
    expect([0, 1]).toContain(inactiveUser.status)
  })
})

describe("Article 类型", () => {
  it("应包含所有必需字段", () => {
    const article: Article = {
      id: "uuid",
      title: "Test",
      slug: "test",
      excerpt: "Excerpt",
      content: "<p>Content</p>",
      cover: "",
      categoryId: "cat-uuid",
      authorId: "author-uuid",
      status: 1,
      isTop: false,
      isRecommend: false,
      viewCount: 42,
      seoTitle: "",
      seoKeywords: "",
      seoDesc: "",
      publishedAt: "2026-01-01T00:00:00Z",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    }
    expect(article.viewCount).toBe(42)
    expect(article.status).toBe(1)
  })

  it("应支持可选关联字段", () => {
    const article: Article = {
      id: "uuid", title: "T", slug: "t", excerpt: "", content: "c",
      cover: "", categoryId: "c", authorId: "a", status: 1,
      isTop: false, isRecommend: false, viewCount: 0,
      seoTitle: "", seoKeywords: "", seoDesc: "",
      publishedAt: null, createdAt: "", updatedAt: "",
      category: { id: "c", name: "Cat", slug: "cat", parentId: null, type: "article", cover: "", description: "", sortOrder: 0, seoTitle: "", seoKeywords: "", seoDesc: "" },
      author: { id: "a", nickname: "Author", avatar: "" },
      tags: [{ id: "t1", name: "Tag", slug: "tag", color: "#fff" }],
    }
    expect(article.category?.name).toBe("Cat")
    expect(article.tags?.length).toBe(1)
  })
})

describe("Category 类型", () => {
  it("type 应只接受 article 或 product", () => {
    const articleCat: Category = {
      id: "1", name: "Articles", slug: "articles", parentId: null,
      type: "article", cover: "", description: "", sortOrder: 0,
      seoTitle: "", seoKeywords: "", seoDesc: "",
    }
    const productCat: Category = {
      id: "2", name: "Products", slug: "products", parentId: null,
      type: "product", cover: "", description: "", sortOrder: 0,
      seoTitle: "", seoKeywords: "", seoDesc: "",
    }
    expect(articleCat.type).toBe("article")
    expect(productCat.type).toBe("product")
  })
})

describe("LoginResponse 类型", () => {
  it("应包含 tokens 和 user", () => {
    const response: LoginResponse = {
      accessToken: "access.jwt.token",
      refreshToken: "refresh.jwt.token",
      user: {
        id: "1", username: "admin", nickname: "Admin",
        email: "", phone: "", avatar: "", roleId: "r",
        status: 1, createdAt: "", updatedAt: "",
      },
    }
    expect(response.accessToken).toBeTruthy()
    expect(response.refreshToken).toBeTruthy()
    expect(response.user.username).toBe("admin")
  })
})

describe("ProductSku 类型", () => {
  it("应包含价格和库存", () => {
    const sku: ProductSku = {
      id: "sku-1", articleId: "article-1",
      name: "Red / XL", price: 99.99, stock: 100,
      attrs: { color: "Red", size: "XL" }, isActive: true,
    }
    expect(sku.price).toBe(99.99)
    expect(sku.stock).toBe(100)
    expect(sku.attrs.color).toBe("Red")
  })
})

describe("DashboardOverview 类型", () => {
  it("应包含所有统计字段", () => {
    const overview: DashboardOverview = {
      articles: 100, products: 50, members: 200,
      inquiries: 10, todayViews: 1000, todayRegister: 5,
    }
    expect(overview.articles).toBe(100)
    expect(overview.todayViews).toBe(1000)
  })
})

describe("TrendData 类型", () => {
  it("应包含日期和指标", () => {
    const trend: TrendData = {
      date: "2026-04-09", views: 500, articles: 5, members: 3,
    }
    expect(trend.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(trend.views).toBe(500)
  })
})

describe("Media 类型", () => {
  it("应包含文件元数据", () => {
    const media: Media = {
      id: "m-1", filename: "photo.jpg", originalName: "my-photo.jpg",
      mimeType: "image/jpeg", size: 1024000, url: "/uploads/photo.jpg",
      width: 1920, height: 1080, uploaderId: "user-1", createdAt: "2026-01-01",
    }
    expect(media.mimeType).toBe("image/jpeg")
    expect(media.width).toBe(1920)
  })

  it("应允许 null 尺寸（非图片文件）", () => {
    const media: Media = {
      id: "m-2", filename: "doc.pdf", originalName: "document.pdf",
      mimeType: "application/pdf", size: 2048000, url: "/uploads/doc.pdf",
      width: null, height: null, uploaderId: "user-1", createdAt: "2026-01-01",
    }
    expect(media.width).toBeNull()
    expect(media.height).toBeNull()
  })
})
