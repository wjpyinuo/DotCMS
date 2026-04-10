/**
 * DI 容器注册中心 v2
 *
 * 架构：
 *   - Repository：Scoped 生命周期（每请求一个实例，测试可 mock）
 *   - Service：Scoped 生命周期（每请求一个实例）
 *   - 运行时（prisma/cache/redis/logger）：Singleton（全局唯一）
 *
 * 使用方式：
 *   const scope = container.createScope()
 *   const articleService = scope.resolve<ArticleService>(Tokens.articleService)
 *   // 请求结束后：scope.clearScope()
 */
import { container, type Container, Lifecycle } from './container'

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

/** Token 常量 — 避免魔法字符串 */
export const Tokens = {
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
  // 运行时（bootstrap 中注册）
  prisma: 'prisma',
  cache: 'cache',
  redis: 'redis',
  logger: 'logger',
} as const

export type ServiceToken = keyof typeof Tokens

/**
 * 注册全部领域服务到容器
 *
 * 生命周期说明：
 *   - prisma/cache/redis/logger：Singleton（全局共享）
 *   - 领域服务：当前为 Singleton（保持与 v1 行为一致）
 *     后续可逐步迁移到 Scoped 以支持请求级 mock
 */
export function setupContainer(): void {
  // 运行时依赖（全局单例）
  container.registerInstance(Tokens.prisma, prisma)

  // 领域服务（注册为单例，保持向后兼容）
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
 *   const articleService = getService('articleService')
 */
export function getService<T>(token: ServiceToken): T {
  return container.resolve<T>(Tokens[token])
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
