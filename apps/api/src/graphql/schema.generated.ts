/**
 * ⚠️  AUTO-GENERATED — DO NOT EDIT MANUALLY
 * 由 scripts/generate-graphql-schema.mjs 从 Prisma Schema 自动生成
 * 生成时间: 2026-04-11T22:43:28.145Z
 */
import { buildSchema } from 'graphql'

export const generatedSchema = buildSchema(`
  scalar DateTime
  scalar JSON

  type ProductSku {
    tenantId: String!
    id: String!
    articleId: String!
    name: String!
    price: Float!
    stock: Int!
    attrs: JSON!
    tenant: Tenant
    article: Article!
  }

  type ProductAttribute {
    tenantId: String!
    id: String!
    name: String!
    type: String!
    options: JSON![JSON!]!
    sortOrder: Int!
    createdAt: DateTime!
    updatedAt: DateTime!
    tenant: Tenant
  }

  type Inquiry {
    tenantId: String!
    id: String!
    userId: String
    name: String!
    phone: String!
    email: String!
    company: String!
    content: String!
    articleId: String
    status: Int!
    reply: String!
    repliedAt: DateTime
    deletedAt: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
    tenant: Tenant
    user: User
  }

  type Message {
    tenantId: String!
    id: String!
    userId: String!
    title: String!
    content: String!
    type: String!
    isRead: Boolean!
    createdAt: DateTime!
    tenant: Tenant
    user: User!
  }

  type PointLog {
    tenantId: String!
    id: String!
    userId: String!
    amount: Int!
    reason: String!
    createdAt: DateTime!
    tenant: Tenant
  }

  type LotteryActivity {
    tenantId: String!
    id: String!
    name: String!
    description: String!
    type: String!
    cover: String!
    status: Int!
    startTime: DateTime
    endTime: DateTime
    dailyLimit: Int!
    totalLimit: Int!
    sortOrder: Int!
    deletedAt: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
    prizes: LotteryPrize![LotteryPrize!]!
    draws: LotteryDraw![LotteryDraw!]!
    records: LotteryRecord![LotteryRecord!]!
    tenant: Tenant
  }

  type LotteryPrize {
    tenantId: String!
    id: String!
    activityId: String!
    name: String!
    image: String!
    level: String!
    type: String!
    value: String!
    probability: Float!
    stock: Int!
    drawn: Int!
    dailyLimit: Int!
    sortOrder: Int!
    isActive: Boolean!
    createdAt: DateTime!
    updatedAt: DateTime!
    records: LotteryRecord![LotteryRecord!]!
    tenant: Tenant
    activity: LotteryActivity!
  }

  type LotteryDraw {
    tenantId: String!
    id: String!
    activityId: String!
    userId: String!
    drawCount: Int!
    prizeId: String
    prizeName: String!
    isWin: Boolean!
    ip: String!
    createdAt: DateTime!
    tenant: Tenant
    activity: LotteryActivity!
  }

  type LotteryRecord {
    tenantId: String!
    id: String!
    activityId: String!
    prizeId: String
    userId: String!
    prizeName: String!
    prizeType: String!
    prizeValue: String!
    status: Int!
    createdAt: DateTime!
    tenant: Tenant
    activity: LotteryActivity!
    prize: LotteryPrize
  }

  type LotteryDrawArchive {
    tenantId: String!
    id: String!
    activityId: String!
    userId: String!
    drawCount: Int!
    prizeId: String
    prizeName: String!
    isWin: Boolean!
    ip: String!
    createdAt: DateTime!
    archivedAt: DateTime!
    tenant: Tenant
  }

  type Article {
    id: String!
    tenantId: String!
    title: String!
    slug: String!
    excerpt: String!
    content: String!
    cover: String!
    categoryId: String
    authorId: String!
    status: Int!
    isTop: Boolean!
    isRecommend: Boolean!
    viewCount: Int!
    seoTitle: String!
    seoKeywords: String!
    seoDesc: String!
    publishedAt: DateTime
    deletedAt: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
    tags: Tag![Tag!]!
    comments: Comment![Comment!]!
    favorites: Favorite![Favorite!]!
    skus: ProductSku![ProductSku!]!
    tenant: Tenant
    category: Category
    author: User!
  }

  type Category {
    tenantId: String!
    id: String!
    name: String!
    slug: String!
    parentId: String
    path: String!
    depth: Int!
    type: String!
    cover: String!
    description: String!
    sortOrder: Int!
    seoTitle: String!
    seoKeywords: String!
    seoDesc: String!
    deletedAt: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
    articles: Article![Article!]!
    tenant: Tenant
  }

  type Tag {
    tenantId: String!
    id: String!
    name: String!
    slug: String!
    color: String!
    createdAt: DateTime!
    articles: Article![Article!]!
    tenant: Tenant
  }

  type Page {
    tenantId: String!
    id: String!
    title: String!
    slug: String!
    content: String!
    cover: String!
    status: Int!
    isHome: Boolean!
    seoTitle: String!
    seoKeywords: String!
    seoDesc: String!
    deletedAt: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
    tenant: Tenant
  }

  type ArticleRevision {
    tenantId: String!
    id: String!
    articleId: String!
    version: Int!
    title: String!
    content: String!
    excerpt: String!
    authorId: String!
    createdAt: DateTime!
    tenant: Tenant
  }

  type ContentRelation {
    tenantId: String!
    id: String!
    sourceType: String!
    sourceId: String!
    targetType: String!
    targetId: String!
    relationType: String!
    sortOrder: Int!
    createdAt: DateTime!
    tenant: Tenant
  }

  type Comment {
    tenantId: String!
    id: String!
    articleId: String!
    userId: String!
    parentId: String
    content: String!
    status: Int!
    deletedAt: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
    tenant: Tenant
    article: Article!
    user: User!
  }

  type Favorite {
    tenantId: String!
    id: String!
    userId: String!
    articleId: String!
    createdAt: DateTime!
    tenant: Tenant
    user: User!
    article: Article!
  }

  type Translation {
    tenantId: String!
    id: String!
    contentType: String!
    contentId: String!
    locale: String!
    title: String!
    content: String!
    excerpt: String!
    createdAt: DateTime!
    updatedAt: DateTime!
    tenant: Tenant
  }

  type Media {
    tenantId: String!
    id: String!
    filename: String!
    originalName: String!
    mimeType: String!
    size: Int!
    url: String!
    width: Int
    height: Int
    uploaderId: String!
    deletedAt: DateTime
    createdAt: DateTime!
    tenant: Tenant
  }

  type Navigation {
    tenantId: String!
    id: String!
    name: String!
    location: String!
    items: JSON![JSON!]!
    deletedAt: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
    tenant: Tenant
  }

  type Redirect {
    tenantId: String!
    id: String!
    source: String!
    target: String!
    statusCode: Int!
    isActive: Boolean!
    hitCount: Int!
    createdAt: DateTime!
    updatedAt: DateTime!
    tenant: Tenant
  }

  type SystemConfig {
    tenantId: String!
    id: String!
    key: String!
    value: String!
    group: String!
    createdAt: DateTime!
    updatedAt: DateTime!
    tenant: Tenant
  }

  type OperationLog {
    tenantId: String!
    id: String!
    userId: String
    module: String!
    action: String!
    detail: String!
    ip: String!
    userAgent: String!
    createdAt: DateTime!
    tenant: Tenant
  }

  type Link {
    tenantId: String!
    id: String!
    name: String!
    url: String!
    logo: String!
    sortOrder: Int!
    status: Int!
    deletedAt: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
    tenant: Tenant
  }

  type Form {
    tenantId: String!
    id: String!
    name: String!
    slug: String!
    description: String!
    fields: JSON![JSON!]!
    isActive: Boolean!
    deletedAt: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
    submissions: FormSubmission![FormSubmission!]!
    tenant: Tenant
  }

  type FormSubmission {
    tenantId: String!
    id: String!
    formId: String!
    data: JSON!
    isRead: Boolean!
    createdAt: DateTime!
    tenant: Tenant
    form: Form!
  }

  type CustomerServiceSession {
    tenantId: String!
    id: String!
    visitorName: String!
    visitorIp: String!
    visitorInfo: JSON!
    tenant: Tenant
  }

  type CustomerServiceMessage {
    tenantId: String!
    id: String!
    sessionId: String!
    sender: String!
    content: String!
    msgType: String!
    metadata: JSON!
    tenant: Tenant
    session: CustomerServiceSession!
  }

  type Webhook {
    tenantId: String!
    id: String!
    name: String!
    url: String!
    secret: String!
    events: JSON![JSON!]!
    isActive: Boolean!
    deletedAt: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
    tenant: Tenant
  }

  type ContentModel {
    tenantId: String!
    id: String!
    name: String!
    slug: String!
    description: String!
    icon: String!
    deletedAt: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
    fields: ContentModelField![ContentModelField!]!
    entries: ContentEntry![ContentEntry!]!
    tenant: Tenant
  }

  type ContentModelField {
    tenantId: String!
    id: String!
    modelId: String!
    name: String!
    label: String!
    type: String!
    required: Boolean!
    options: JSON!
    tenant: Tenant
    model: ContentModel!
  }

  type ContentEntry {
    tenantId: String!
    id: String!
    modelId: String!
    data: JSON!
    status: Int!
    createdAt: DateTime!
    updatedAt: DateTime!
    tenant: Tenant
    model: ContentModel!
  }

  type Plugin {
    tenantId: String!
    id: String!
    name: String!
    slug: String!
    version: String!
    config: JSON!
    tenant: Tenant
  }

  type OperationLogArchive {
    tenantId: String!
    id: String!
    userId: String
    module: String!
    action: String!
    detail: String!
    ip: String!
    userAgent: String!
    createdAt: DateTime!
    archivedAt: DateTime!
    tenant: Tenant
  }

  type User {
    id: String!
    tenantId: String!
    username: String!
    nickname: String!
    email: String!
    phone: String!
    avatar: String!
    roleId: String!
    status: Int!
    twoFactorEnabled: Boolean!
    deletedAt: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
    articles: Article![Article!]!
    comments: Comment![Comment!]!
    favorites: Favorite![Favorite!]!
    messages: Message![Message!]!
    oauthAccounts: OAuthAccount![OAuthAccount!]!
    inquiries: Inquiry![Inquiry!]!
    tenant: Tenant
    role: Role!
  }

  type Role {
    tenantId: String!
    id: String!
    name: String!
    slug: String!
    isSystem: Boolean!
    createdAt: DateTime!
    updatedAt: DateTime!
    users: User![User!]!
    rolePermissions: RolePermission![RolePermission!]!
    tenant: Tenant
  }

  type Permission {
    tenantId: String!
    id: String!
    resource: String!
    action: String!
    label: String!
    createdAt: DateTime!
    rolePermissions: RolePermission![RolePermission!]!
    tenant: Tenant
  }

  type RolePermission {
    tenantId: String!
    id: String!
    roleId: String!
    permissionId: String!
    createdAt: DateTime!
    tenant: Tenant
    role: Role!
    permission: Permission!
  }

  type OAuthAccount {
    tenantId: String!
    id: String!
    userId: String!
    provider: String!
    providerId: String!
    providerData: JSON!
    tenant: Tenant
    user: User
  }

  type Pagination { page: Int!, pageSize: Int!, total: Int!, totalPages: Int! }

  type Query {
    productSkus(page: Int = 1, pageSize: Int = 20): ProductSkuConnection!
    productSku(id: String!): ProductSku
    productAttributes(page: Int = 1, pageSize: Int = 20): ProductAttributeConnection!
    productAttribute(id: String!): ProductAttribute
    inquirys(page: Int = 1, pageSize: Int = 20): InquiryConnection!
    inquiry(id: String!): Inquiry
    messages(page: Int = 1, pageSize: Int = 20): MessageConnection!
    message(id: String!): Message
    pointLogs(page: Int = 1, pageSize: Int = 20): PointLogConnection!
    pointLog(id: String!): PointLog
    lotteryActivitys(page: Int = 1, pageSize: Int = 20): LotteryActivityConnection!
    lotteryActivity(id: String!): LotteryActivity
    lotteryPrizes(page: Int = 1, pageSize: Int = 20): LotteryPrizeConnection!
    lotteryPrize(id: String!): LotteryPrize
    lotteryDraws(page: Int = 1, pageSize: Int = 20): LotteryDrawConnection!
    lotteryDraw(id: String!): LotteryDraw
    lotteryRecords(page: Int = 1, pageSize: Int = 20): LotteryRecordConnection!
    lotteryRecord(id: String!): LotteryRecord
    lotteryDrawArchives(page: Int = 1, pageSize: Int = 20): LotteryDrawArchiveConnection!
    lotteryDrawArchive(id: String!): LotteryDrawArchive
    articles(page: Int = 1, pageSize: Int = 20): ArticleConnection!
    article(id: String!): Article
    categorys(page: Int = 1, pageSize: Int = 20): CategoryConnection!
    category(id: String!): Category
    tags(page: Int = 1, pageSize: Int = 20): TagConnection!
    tag(id: String!): Tag
    pages(page: Int = 1, pageSize: Int = 20): PageConnection!
    page(id: String!): Page
    articleRevisions(page: Int = 1, pageSize: Int = 20): ArticleRevisionConnection!
    articleRevision(id: String!): ArticleRevision
    contentRelations(page: Int = 1, pageSize: Int = 20): ContentRelationConnection!
    contentRelation(id: String!): ContentRelation
    comments(page: Int = 1, pageSize: Int = 20): CommentConnection!
    comment(id: String!): Comment
    favorites(page: Int = 1, pageSize: Int = 20): FavoriteConnection!
    favorite(id: String!): Favorite
    translations(page: Int = 1, pageSize: Int = 20): TranslationConnection!
    translation(id: String!): Translation
    medias(page: Int = 1, pageSize: Int = 20): MediaConnection!
    media(id: String!): Media
    navigations(page: Int = 1, pageSize: Int = 20): NavigationConnection!
    navigation(id: String!): Navigation
    redirects(page: Int = 1, pageSize: Int = 20): RedirectConnection!
    redirect(id: String!): Redirect
    systemConfigs(page: Int = 1, pageSize: Int = 20): SystemConfigConnection!
    systemConfig(id: String!): SystemConfig
    operationLogs(page: Int = 1, pageSize: Int = 20): OperationLogConnection!
    operationLog(id: String!): OperationLog
    links(page: Int = 1, pageSize: Int = 20): LinkConnection!
    link(id: String!): Link
    forms(page: Int = 1, pageSize: Int = 20): FormConnection!
    form(id: String!): Form
    formSubmissions(page: Int = 1, pageSize: Int = 20): FormSubmissionConnection!
    formSubmission(id: String!): FormSubmission
    customerServiceSessions(page: Int = 1, pageSize: Int = 20): CustomerServiceSessionConnection!
    customerServiceSession(id: String!): CustomerServiceSession
    customerServiceMessages(page: Int = 1, pageSize: Int = 20): CustomerServiceMessageConnection!
    customerServiceMessage(id: String!): CustomerServiceMessage
    webhooks(page: Int = 1, pageSize: Int = 20): WebhookConnection!
    webhook(id: String!): Webhook
    contentModels(page: Int = 1, pageSize: Int = 20): ContentModelConnection!
    contentModel(id: String!): ContentModel
    contentModelFields(page: Int = 1, pageSize: Int = 20): ContentModelFieldConnection!
    contentModelField(id: String!): ContentModelField
    contentEntrys(page: Int = 1, pageSize: Int = 20): ContentEntryConnection!
    contentEntry(id: String!): ContentEntry
    plugins(page: Int = 1, pageSize: Int = 20): PluginConnection!
    plugin(id: String!): Plugin
    operationLogArchives(page: Int = 1, pageSize: Int = 20): OperationLogArchiveConnection!
    operationLogArchive(id: String!): OperationLogArchive
    users(page: Int = 1, pageSize: Int = 20): UserConnection!
    user(id: String!): User
    roles(page: Int = 1, pageSize: Int = 20): RoleConnection!
    role(id: String!): Role
    permissions(page: Int = 1, pageSize: Int = 20): PermissionConnection!
    permission(id: String!): Permission
    rolePermissions(page: Int = 1, pageSize: Int = 20): RolePermissionConnection!
    rolePermission(id: String!): RolePermission
    oAuthAccounts(page: Int = 1, pageSize: Int = 20): OAuthAccountConnection!
    oAuthAccount(id: String!): OAuthAccount
  }

  type ProductSkuConnection { items: [ProductSku!]!, pagination: Pagination! }
  type ProductAttributeConnection { items: [ProductAttribute!]!, pagination: Pagination! }
  type InquiryConnection { items: [Inquiry!]!, pagination: Pagination! }
  type MessageConnection { items: [Message!]!, pagination: Pagination! }
  type PointLogConnection { items: [PointLog!]!, pagination: Pagination! }
  type LotteryActivityConnection { items: [LotteryActivity!]!, pagination: Pagination! }
  type LotteryPrizeConnection { items: [LotteryPrize!]!, pagination: Pagination! }
  type LotteryDrawConnection { items: [LotteryDraw!]!, pagination: Pagination! }
  type LotteryRecordConnection { items: [LotteryRecord!]!, pagination: Pagination! }
  type LotteryDrawArchiveConnection { items: [LotteryDrawArchive!]!, pagination: Pagination! }
  type ArticleConnection { items: [Article!]!, pagination: Pagination! }
  type CategoryConnection { items: [Category!]!, pagination: Pagination! }
  type TagConnection { items: [Tag!]!, pagination: Pagination! }
  type PageConnection { items: [Page!]!, pagination: Pagination! }
  type ArticleRevisionConnection { items: [ArticleRevision!]!, pagination: Pagination! }
  type ContentRelationConnection { items: [ContentRelation!]!, pagination: Pagination! }
  type CommentConnection { items: [Comment!]!, pagination: Pagination! }
  type FavoriteConnection { items: [Favorite!]!, pagination: Pagination! }
  type TranslationConnection { items: [Translation!]!, pagination: Pagination! }
  type MediaConnection { items: [Media!]!, pagination: Pagination! }
  type NavigationConnection { items: [Navigation!]!, pagination: Pagination! }
  type RedirectConnection { items: [Redirect!]!, pagination: Pagination! }
  type SystemConfigConnection { items: [SystemConfig!]!, pagination: Pagination! }
  type OperationLogConnection { items: [OperationLog!]!, pagination: Pagination! }
  type LinkConnection { items: [Link!]!, pagination: Pagination! }
  type FormConnection { items: [Form!]!, pagination: Pagination! }
  type FormSubmissionConnection { items: [FormSubmission!]!, pagination: Pagination! }
  type CustomerServiceSessionConnection { items: [CustomerServiceSession!]!, pagination: Pagination! }
  type CustomerServiceMessageConnection { items: [CustomerServiceMessage!]!, pagination: Pagination! }
  type WebhookConnection { items: [Webhook!]!, pagination: Pagination! }
  type ContentModelConnection { items: [ContentModel!]!, pagination: Pagination! }
  type ContentModelFieldConnection { items: [ContentModelField!]!, pagination: Pagination! }
  type ContentEntryConnection { items: [ContentEntry!]!, pagination: Pagination! }
  type PluginConnection { items: [Plugin!]!, pagination: Pagination! }
  type OperationLogArchiveConnection { items: [OperationLogArchive!]!, pagination: Pagination! }
  type UserConnection { items: [User!]!, pagination: Pagination! }
  type RoleConnection { items: [Role!]!, pagination: Pagination! }
  type PermissionConnection { items: [Permission!]!, pagination: Pagination! }
  type RolePermissionConnection { items: [RolePermission!]!, pagination: Pagination! }
  type OAuthAccountConnection { items: [OAuthAccount!]!, pagination: Pagination! }
`)
