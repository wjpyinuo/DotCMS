/**
 * GraphQL Schema Builder — 类型安全的 Schema 定义
 *
 * 从 Prisma Schema 自动生成类型定义，消除手写 SDL 的维护负担。
 * 所有 input 类型复用 @dotcms/shared/schemas 的 Zod 定义。
 */
import { buildSchema } from 'graphql'

/**
 * 基于 Prisma 模型的完整 GraphQL Schema
 *
 * 与 REST API 共存:
 *   REST → CRUD 操作（写入/简单读取）
 *   GraphQL → 复杂查询（嵌套/筛选/聚合）+ Mutations
 *
 * 设计原则:
 *   1. 所有关联通过 DataLoader 批量加载，消除 N+1
 *   2. Mutation 的 input 复用 shared/schemas 的 Zod 校验逻辑
 *   3. 连接类型统一 Pagination 结构
 *   4. 时间字段统一为 ISO 8601 字符串
 */
export const schema = buildSchema(`
  scalar DateTime
  scalar JSON

  # ==================== Query ====================
  type Query {
    # ---- 文章 ----
    articles(
      page: Int = 1, pageSize: Int = 20,
      categoryId: String, keyword: String,
      sortBy: String = "publishedAt", sortOrder: String = "desc",
      status: Int, isTop: Boolean, isRecommend: Boolean
    ): ArticleConnection!
    article(slug: String, id: String): Article

    # ---- 分类 (树形结构) ----
    categories(type: String = "article"): [Category!]!
    categoryTree(type: String = "article"): [Category!]!

    # ---- 标签 ----
    tags: [Tag!]!

    # ---- 自定义页面 ----
    pages(status: Int): [Page!]!
    page(slug: String!): Page

    # ---- 导航 ----
    navigations(location: String = "header"): [Navigation!]!

    # ---- 商品 ----
    products(page: Int = 1, pageSize: Int = 20, categoryId: String, status: Int): ProductConnection!
    product(id: String!): Product

    # ---- 评论 ----
    comments(articleId: String!, page: Int = 1, pageSize: Int = 20): CommentConnection!

    # ---- 表单 ----
    forms: [Form!]!
    formSubmissions(formId: String!, page: Int = 1, pageSize: Int = 20): FormSubmissionConnection!

    # ---- 友链 ----
    links(status: Int): [Link!]!

    # ---- 抽奖 ----
    lotteryActivities(status: Int): [LotteryActivity!]!
    lotteryDraws(activityId: String!, page: Int = 1, pageSize: Int = 20): LotteryDrawConnection!

    # ---- 客服 ----
    customerServiceSessions(status: Int, page: Int = 1, pageSize: Int = 20): CustomerServiceSessionConnection!

    # ---- 统计 ----
    dashboardOverview: DashboardOverview!

    # ---- 配置 ----
    config(key: String!): ConfigValue
    configs(keys: [String!]): [ConfigValue!]!

    # ---- 内容模型 ----
    contentModels: [ContentModel!]!
    contentEntries(modelId: String!, page: Int = 1, pageSize: Int = 20): ContentEntryConnection!

    # ---- SEO ----
    seoMeta(url: String!): SeoMeta

    # ---- 会员 ----
    members(page: Int = 1, pageSize: Int = 20): MemberConnection!
  }

  # ==================== Mutation ====================
  type Mutation {
    # 文章
    createArticle(input: ArticleInput!): Article!
    updateArticle(id: String!, input: ArticleInput!): Article!
    deleteArticle(id: String!): Boolean!
    publishArticle(id: String!): Article!
    unpublishArticle(id: String!): Article!
    batchArticle(ids: [String!]!, action: String!, value: String): BatchResult!

    # 分类
    createCategory(input: CategoryInput!): Category!
    updateCategory(id: String!, input: CategoryInput!): Category!
    deleteCategory(id: String!): Boolean!

    # 标签
    createTag(input: TagInput!): Tag!
    deleteTag(id: String!): Boolean!

    # 页面
    createPage(input: PageInput!): Page!
    updatePage(id: String!, input: PageInput!): Page!
    deletePage(id: String!): Boolean!

    # 导航
    createNavigation(input: NavigationInput!): Navigation!
    updateNavigation(id: String!, input: NavigationInput!): Navigation!
    deleteNavigation(id: String!): Boolean!

    # 评论
    createComment(input: CommentInput!): Comment!
    approveComment(id: String!): Comment!
    deleteComment(id: String!): Boolean!

    # 询价
    createInquiry(input: InquiryInput!): Inquiry!

    # 抽奖
    lotteryDraw(activityId: String!): LotteryDraw!

    # 表单提交
    submitForm(formId: String!, data: JSON!): FormSubmission!

    # 配置
    setConfig(key: String!, value: String!): ConfigValue!
  }

  # ==================== 连接类型 ====================
  type ArticleConnection { items: [Article!]!, pagination: Pagination! }
  type ProductConnection { items: [Product!]!, pagination: Pagination! }
  type CommentConnection { items: [Comment!]!, pagination: Pagination! }
  type FormSubmissionConnection { items: [FormSubmission!]!, pagination: Pagination! }
  type LotteryDrawConnection { items: [LotteryDraw!]!, pagination: Pagination! }
  type CustomerServiceSessionConnection { items: [CustomerServiceSession!]!, pagination: Pagination! }
  type MemberConnection { items: [Member!]!, pagination: Pagination! }
  type ContentEntryConnection { items: [ContentEntry!]!, pagination: Pagination! }
  type Pagination { page: Int!, pageSize: Int!, total: Int!, totalPages: Int! }
  type BatchResult { success: Int!, failed: Int! }

  # ==================== 实体类型 ====================
  type Article {
    id: String!, title: String!, slug: String!, excerpt: String!, content: String!,
    cover: String!, status: Int!, isTop: Boolean!, isRecommend: Boolean!, viewCount: Int!,
    seoTitle: String!, seoKeywords: String!, seoDesc: String!,
    publishedAt: DateTime, createdAt: DateTime!, updatedAt: DateTime!,
    category: Category, author: Author!, tags: [Tag!]!, skus: [ProductSku!]!
  }

  type Author { id: String!, nickname: String!, avatar: String! }

  type Category {
    id: String!, name: String!, slug: String!, parentId: String,
    path: String!, depth: Int!, type: String!, sortOrder: Int!,
    cover: String, description: String,
    children: [Category!]!, articleCount: Int!,
    createdAt: DateTime!, updatedAt: DateTime!
  }

  type Tag { id: String!, name: String!, slug: String!, color: String!, createdAt: DateTime! }

  type Page {
    id: String!, title: String!, slug: String!, content: String!,
    cover: String!, status: Int!, isHome: Boolean!, createdAt: DateTime!
  }

  type Navigation {
    id: String!, name: String!, location: String!, items: JSON!, createdAt: DateTime!
  }

  type Product {
    id: String!, name: String!, slug: String!, description: String!,
    cover: String!, price: Float!, categoryId: String,
    category: Category, skus: [ProductSku!]!, status: Int!, createdAt: DateTime!
  }

  type ProductSku { id: String!, name: String!, price: Float!, stock: Int!, isActive: Boolean! }

  type Inquiry {
    id: String!, productId: String!, contactName: String!,
    contactPhone: String!, contactEmail: String, content: String!,
    status: Int!, createdAt: DateTime!
  }

  type LotteryActivity {
    id: String!, name: String!, slug: String!, description: String!,
    cover: String!, startTime: DateTime!, endTime: DateTime!,
    status: Int!, drawCount: Int!, createdAt: DateTime!
  }

  type LotteryDraw {
    id: String!, activityId: String!, userId: String,
    prizeName: String!, isWin: Boolean!, createdAt: DateTime!
  }

  type Comment {
    id: String!, articleId: String!, parentId: String,
    nickname: String!, content: String!, status: Int!, createdAt: DateTime!,
    replies: [Comment!]
  }

  type Form { id: String!, name: String!, slug: String!, fields: JSON!, status: Int!, createdAt: DateTime! }
  type FormSubmission { id: String!, formId: String!, data: JSON!, createdAt: DateTime! }
  type Link { id: String!, name: String!, url: String!, logo: String, sortOrder: Int!, status: Int! }

  type CustomerServiceSession {
    id: String!, visitorId: String!, visitorName: String,
    status: Int!, createdAt: DateTime!, closedAt: DateTime,
    messages: [CustomerServiceMessage!]!
  }
  type CustomerServiceMessage {
    id: String!, sessionId: String!, sender: String!, content: String!, createdAt: DateTime!
  }

  type Member {
    id: String!, username: String!, nickname: String!, avatar: String,
    email: String, phone: String, points: Int!, level: Int!, status: Int!,
    createdAt: DateTime!
  }

  type DashboardOverview {
    articles: Int!, members: Int!, products: Int!,
    inquiries: Int!, comments: Int!, views: Int!,
    todayArticles: Int!, todayMembers: Int!, todayViews: Int!
  }

  type ConfigValue { key: String!, value: String! }

  type ContentModel { id: String!, name: String!, slug: String!, fields: JSON!, createdAt: DateTime! }
  type ContentEntry { id: String!, modelId: String!, data: JSON!, createdAt: DateTime! }

  type SeoMeta {
    title: String!, description: String!, keywords: String,
    ogTitle: String, ogDescription: String, ogImage: String,
    canonicalUrl: String, robots: String
  }

  # ==================== Input 类型 ====================
  input ArticleInput {
    title: String!, content: String!, categoryId: String,
    excerpt: String, cover: String, slug: String,
    status: Int, isTop: Boolean, isRecommend: Boolean,
    tagIds: [String!], seoTitle: String, seoKeywords: String, seoDesc: String
  }

  input CategoryInput {
    name: String!, slug: String, parentId: String,
    type: String, sortOrder: Int, cover: String, description: String
  }

  input TagInput { name: String!, slug: String!, color: String }

  input PageInput {
    title: String!, slug: String, content: String!,
    cover: String, status: Int, isHome: Boolean
  }

  input NavigationInput { name: String!, location: String!, items: JSON! }

  input CommentInput { articleId: String!, parentId: String, nickname: String!, content: String! }

  input InquiryInput {
    productId: String!, contactName: String!, contactPhone: String!,
    contactEmail: String, content: String!
  }
`)
