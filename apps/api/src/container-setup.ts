/**
 * DI 容器注册中心 v2
 *
 * 架构：
 *   - prisma/cache/redis/logger：Singleton（全局唯一）
 *   - Repository：通过工厂创建，注入 DI prisma（测试可注入 mock）
 *   - Service：Singleton（保持向后兼容，后续可迁 Scoped）
 *
 * 使用方式：
 *   // 生产环境 — 从容器获取
 *   const repo = container.resolve<ArticleRepository>(Tokens.articleRepository)
 *
 *   // 测试环境 — 直接注入 mock
 *   const repo = new ArticleRepository(mockPrisma)
 */
import { container, type Container } from './container'

// ---- Prisma Client ----
import { prisma } from '@dotcms/db'

// ---- 领域服务 ----
import { articleService } from './services/domain/article.service'
import { authService } from './services/domain/auth.service'
import { categoryService } from './services/domain/category.service'
import { commentService } from './services/domain/comment.service'
import { configService } from './services/domain/config.service'
import { customerServiceSvc } from './services/domain/customer-service.service'
import { customModelService } from './services/domain/custom-model.service'
import { dashboardService } from './services/domain/dashboard.service'
import { formService } from './services/domain/form.service'
import { inquiryService } from './services/domain/inquiry.service'
import { linkService } from './services/domain/link.service'
import { logService } from './services/domain/log.service'
import { lotteryService } from './services/domain/lottery.service'
import { mediaService } from './services/domain/media.service'
import { memberService } from './services/domain/member.service'
import { navigationService } from './services/domain/navigation.service'
import { pageService } from './services/domain/page.service'
import { productAttrService } from './services/domain/product-attr.service'
import { revisionService } from './services/domain/revision.service'
import { roleService } from './services/domain/role.service'
import { seoService } from './services/domain/seo.service'
import { skuService } from './services/domain/sku.service'
import { systemService } from './services/domain/system.service'
import { tagService } from './services/domain/tag.service'

// ---- Repository 类（工厂模式）----
import { ArticleRepository } from './repositories/article.repository'
import { CategoryRepository } from './repositories/category.repository'
import { CommentRepository } from './repositories/comment.repository'
import { ConfigRepository } from './repositories/config.repository'
import { CustomerServiceRepository } from './repositories/customer-service.repository'
import { DashboardRepository } from './repositories/dashboard.repository'
import { FormRepository } from './repositories/form.repository'
import { InquiryRepository } from './repositories/inquiry.repository'
import { LinkRepository } from './repositories/link.repository'
import { MediaRepository } from './repositories/media.repository'
import { NavigationRepository } from './repositories/navigation.repository'
import { OAuthRepository } from './repositories/oauth.repository'
import { PageRepository } from './repositories/page.repository'
import { PluginRepository } from './repositories/plugin.repository'
import { ProductAttrRepository } from './repositories/product-attr.repository'
import { RevisionRepository } from './repositories/revision.repository'
import { SearchRepository } from './repositories/search.repository'
import { SeoRepository } from './repositories/seo.repository'
import { SkuRepository } from './repositories/sku.repository'
import { SystemRepository } from './repositories/system.repository'
import { TagRepository } from './repositories/tag.repository'
import { TranslationRepository } from './repositories/translation.repository'
import { UserRepository } from './repositories/user.repository'
import { LotteryActivityRepository, LotteryPrizeRepository, LotteryDrawRepository, LotteryRecordRepository } from './repositories/lottery.repository'
import { ContentModelRepository, ContentModelFieldRepository, ContentEntryRepository } from './repositories/custom-model.repository'
import { PermissionRepository, RoleRepository } from './repositories/role.repository'

/** Token 常量 — 避免魔法字符串 */
export const Tokens = {
  // 运行时（bootstrap 中注册）
  prisma: 'prisma',
  cache: 'cache',
  redis: 'redis',
  logger: 'logger',
  // Repository（工厂注入 prisma）
  articleRepository: 'articleRepository',
  categoryRepository: 'categoryRepository',
  commentRepository: 'commentRepository',
  configRepository: 'configRepository',
  customerServiceRepository: 'customerServiceRepository',
  dashboardRepository: 'dashboardRepository',
  formRepository: 'formRepository',
  inquiryRepository: 'inquiryRepository',
  linkRepository: 'linkRepository',
  mediaRepository: 'mediaRepository',
  navigationRepository: 'navigationRepository',
  oauthRepository: 'oauthRepository',
  pageRepository: 'pageRepository',
  pluginRepository: 'pluginRepository',
  productAttrRepository: 'productAttrRepository',
  revisionRepository: 'revisionRepository',
  searchRepository: 'searchRepository',
  seoRepository: 'seoRepository',
  skuRepository: 'skuRepository',
  systemRepository: 'systemRepository',
  tagRepository: 'tagRepository',
  translationRepository: 'translationRepository',
  userRepository: 'userRepository',
  lotteryActivityRepository: 'lotteryActivityRepository',
  lotteryPrizeRepository: 'lotteryPrizeRepository',
  lotteryDrawRepository: 'lotteryDrawRepository',
  lotteryRecordRepository: 'lotteryRecordRepository',
  contentModelRepository: 'contentModelRepository',
  contentModelFieldRepository: 'contentModelFieldRepository',
  contentEntryRepository: 'contentEntryRepository',
  permissionRepository: 'permissionRepository',
  roleRepository: 'roleRepository',
  // 领域服务
  articleService: 'articleService',
  authService: 'authService',
  categoryService: 'categoryService',
  commentService: 'commentService',
  configService: 'configService',
  customerService: 'customerService',
  customModelService: 'customModelService',
  dashboardService: 'dashboardService',
  formService: 'formService',
  inquiryService: 'inquiryService',
  linkService: 'linkService',
  logService: 'logService',
  lotteryService: 'lotteryService',
  mediaService: 'mediaService',
  memberService: 'memberService',
  navigationService: 'navigationService',
  pageService: 'pageService',
  productAttrService: 'productAttrService',
  revisionService: 'revisionService',
  roleService: 'roleService',
  seoService: 'seoService',
  skuService: 'skuService',
  systemService: 'systemService',
  tagService: 'tagService',
} as const

export type ServiceToken = keyof typeof Tokens

/**
 * 注册全部依赖到容器
 *
 * 生命周期说明：
 *   - prisma/cache/redis/logger：Singleton（全局共享）
 *   - Repository：Singleton 工厂（注入 DI prisma，测试可直接 new XxxRepository(mockPrisma)）
 *   - 领域服务：Singleton（保持向后兼容）
 */
export function setupContainer(): void {
  // ===== 运行时依赖（全局单例） =====
  container.registerInstance(Tokens.prisma, prisma)

  // ===== Repository（工厂注入 prisma） =====
  container.register(Tokens.articleRepository, () => new ArticleRepository(prisma))
  container.register(Tokens.categoryRepository, () => new CategoryRepository(prisma))
  container.register(Tokens.commentRepository, () => new CommentRepository(prisma))
  container.register(Tokens.configRepository, () => new ConfigRepository(prisma))
  container.register(Tokens.customerServiceRepository, () => new CustomerServiceRepository(prisma))
  container.register(Tokens.dashboardRepository, () => new DashboardRepository(prisma))
  container.register(Tokens.formRepository, () => new FormRepository(prisma))
  container.register(Tokens.inquiryRepository, () => new InquiryRepository(prisma))
  container.register(Tokens.linkRepository, () => new LinkRepository(prisma))
  container.register(Tokens.mediaRepository, () => new MediaRepository(prisma))
  container.register(Tokens.navigationRepository, () => new NavigationRepository(prisma))
  container.register(Tokens.oauthRepository, () => new OAuthRepository(prisma))
  container.register(Tokens.pageRepository, () => new PageRepository(prisma))
  container.register(Tokens.pluginRepository, () => new PluginRepository(prisma))
  container.register(Tokens.productAttrRepository, () => new ProductAttrRepository(prisma))
  container.register(Tokens.revisionRepository, () => new RevisionRepository(prisma))
  container.register(Tokens.searchRepository, () => new SearchRepository(prisma))
  container.register(Tokens.seoRepository, () => new SeoRepository(prisma))
  container.register(Tokens.skuRepository, () => new SkuRepository(prisma))
  container.register(Tokens.systemRepository, () => new SystemRepository(prisma))
  container.register(Tokens.tagRepository, () => new TagRepository(prisma))
  container.register(Tokens.translationRepository, () => new TranslationRepository(prisma))
  container.register(Tokens.userRepository, () => new UserRepository(prisma))
  container.register(Tokens.lotteryActivityRepository, () => new LotteryActivityRepository(prisma))
  container.register(Tokens.lotteryPrizeRepository, () => new LotteryPrizeRepository(prisma))
  container.register(Tokens.lotteryDrawRepository, () => new LotteryDrawRepository(prisma))
  container.register(Tokens.lotteryRecordRepository, () => new LotteryRecordRepository(prisma))
  container.register(Tokens.contentModelRepository, () => new ContentModelRepository(prisma))
  container.register(Tokens.contentModelFieldRepository, () => new ContentModelFieldRepository(prisma))
  container.register(Tokens.contentEntryRepository, () => new ContentEntryRepository(prisma))
  container.register(Tokens.permissionRepository, () => new PermissionRepository(prisma))
  container.register(Tokens.roleRepository, () => new RoleRepository(prisma))

  // ===== 领域服务（注册为单例，保持向后兼容） =====
  container.registerInstance(Tokens.articleService, articleService)
  container.registerInstance(Tokens.authService, authService)
  container.registerInstance(Tokens.categoryService, categoryService)
  container.registerInstance(Tokens.commentService, commentService)
  container.registerInstance(Tokens.configService, configService)
  container.registerInstance(Tokens.customerService, customerServiceSvc)
  container.registerInstance(Tokens.customModelService, customModelService)
  container.registerInstance(Tokens.dashboardService, dashboardService)
  container.registerInstance(Tokens.formService, formService)
  container.registerInstance(Tokens.inquiryService, inquiryService)
  container.registerInstance(Tokens.linkService, linkService)
  container.registerInstance(Tokens.logService, logService)
  container.registerInstance(Tokens.lotteryService, lotteryService)
  container.registerInstance(Tokens.mediaService, mediaService)
  container.registerInstance(Tokens.memberService, memberService)
  container.registerInstance(Tokens.navigationService, navigationService)
  container.registerInstance(Tokens.pageService, pageService)
  container.registerInstance(Tokens.productAttrService, productAttrService)
  container.registerInstance(Tokens.revisionService, revisionService)
  container.registerInstance(Tokens.roleService, roleService)
  container.registerInstance(Tokens.seoService, seoService)
  container.registerInstance(Tokens.skuService, skuService)
  container.registerInstance(Tokens.systemService, systemService)
  container.registerInstance(Tokens.tagService, tagService)
}

/**
 * 从根容器解析服务 — 兼容旧代码
 *
 * 用法：
 *   import { getService } from '../../container-setup'
 *   const articleService = getService('articleService')  // 自动推断类型
 */
/** 服务令牌 → 实例类型映射（类型安全） */
export interface ServiceMap {
  articleService: typeof articleService
  authService: typeof authService
  categoryService: typeof categoryService
  commentService: typeof commentService
  configService: typeof configService
  customerServiceSvc: typeof customerServiceSvc
  customModelService: typeof customModelService
  dashboardService: typeof dashboardService
  formService: typeof formService
  inquiryService: typeof inquiryService
  linkService: typeof linkService
  logService: typeof logService
  lotteryService: typeof lotteryService
  mediaService: typeof mediaService
  memberService: typeof memberService
  navigationService: typeof navigationService
  pageService: typeof pageService
  productAttrService: typeof productAttrService
  revisionService: typeof revisionService
  roleService: typeof roleService
  seoService: typeof seoService
  skuService: typeof skuService
  systemService: typeof systemService
  tagService: typeof tagService
  [key: string]: unknown
}

export function getService<K extends ServiceToken>(token: K): ServiceMap[K] {
  return container.resolve<ServiceMap[K]>(Tokens[token])
}

/**
 * 创建请求级作用域 — 每个 HTTP 请求应调用一次
 *
 * 返回子容器，继承根容器所有注册，
 * 作用域内创建的 Scoped 实例在请求结束后释放。
 *
 * 用法（中间件中）：
 *   app.use('*', async (c, next) => {
 *     const scope = container.createScope()
 *     c.set('scope', scope)
 *     try { await next() } finally { scope.clearScope() }
 *   })
 *
 *   // 路由中：
 *   const scope = c.get('scope') ?? container
 *   const service = scope.resolve<ArticleService>(Tokens.articleService)
 */
export function createRequestScope(): Container {
  return container.createScope()
}

export { container, type Container }
