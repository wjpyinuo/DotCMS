/**
 * DI 容器注册中心
 *
 * 将所有领域服务注册到全局 IoC 容器，
 * 路由通过 getService() 解析依赖，测试时可注入 mock。
 */
import { container } from './container'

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
  articleService:   'articleService',
  authService:      'authService',
  categoryService:  'categoryService',
  commentService:   'commentService',
  configService:    'configService',
  customerService:  'customerService',
  customModelService: 'customModelService',
  dashboardService: 'dashboardService',
  formService:      'formService',
  inquiryService:   'inquiryService',
  linkService:      'linkService',
  logService:       'logService',
  lotteryService:   'lotteryService',
  mediaService:     'mediaService',
  memberService:    'memberService',
  navigationService: 'navigationService',
  pageService:      'pageService',
  productAttrService: 'productAttrService',
  revisionService:  'revisionService',
  roleService:      'roleService',
  seoService:       'seoService',
  skuService:       'skuService',
  systemService:    'systemService',
  tagService:       'tagService',
  // 运行时（bootstrap 中注册）
  prisma:           'prisma',
  cache:            'cache',
  redis:            'redis',
  logger:           'logger',
} as const

export type ServiceToken = keyof typeof Tokens

/**
 * 注册全部领域服务到容器
 * 应在 bootstrap() 中最早调用
 */
export function setupContainer(): void {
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
 * 从容器解析服务 — 路由层统一入口
 *
 * 用法：
 *   import { getService } from '../../container-setup'
 *   const articleService = getService('articleService')
 *
 * 测试时：
 *   container.registerInstance('articleService', mockArticleService)
 */
export function getService<T>(token: ServiceToken): T {
  return container.resolve<T>(Tokens[token])
}

export { container }
