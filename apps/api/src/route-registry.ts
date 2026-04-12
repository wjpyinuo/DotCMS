/**
 * API v1 路由显式注册表
 *
 * 路由按领域分组（content/commerce/member/system/auth），
 * 所有路由在此显式导入并注册。
 * 好处：编译期类型检查、IDE 跳转、tree-shake 友好。
 */
import type { Hono } from 'hono'

// ---- 内容管理 ----
import { articleRoutes } from './routes/content/article'
import { pageRoutes } from './routes/content/page'
import { categoryRoutes } from './routes/content/category'
import { tagRoutes } from './routes/content/tag'
import { mediaRoutes } from './routes/content/media'
import { commentRoutes } from './routes/content/comment'
import { revisionRoutes } from './routes/content/revision'
import { skuRoutes } from './routes/content/sku'
import { productAttrRoutes } from './routes/content/product-attr'
import { formRoutes } from './routes/content/form'
import { linkRoutes } from './routes/content/link'

// ---- 商务 ----
import { inquiryRoutes } from './routes/commerce/inquiry'
import { customerServiceRoutes } from './routes/commerce/customer-service'
import { customModelRoutes } from './routes/commerce/custom-model'
import { lotteryRoutes } from './routes/commerce/lottery'

// ---- 会员 ----
import { memberRoutes } from './routes/member/member'
import { dashboardRoutes } from './routes/member/dashboard'

// ---- 认证与用户 ----
import { authRoutes } from './routes/auth/auth'
import { userRoutes } from './routes/auth/user'
import { twoFactorApiRoutes } from './routes/auth/two-factor'
import { oauthRoutes } from './routes/auth/oauth'

// ---- 系统 ----
import { roleRoutes } from './routes/system/role'
import { configRoutes } from './routes/system/config'
import { navigationRoutes } from './routes/system/navigation'
import { systemRoutes } from './routes/system/system'
import { logRoutes } from './routes/system/log'
import { pluginRoutes } from './routes/system/plugin'
import { pluginRegistryRoutes } from './routes/system/plugin-registry'
import { seoRoutes } from './routes/system/seo'
import { searchRoutes } from './routes/system/search'
import { translationRoutes } from './routes/system/translation'
import { autoTranslateRoutes } from './routes/system/auto-translate'
import { importExportRoutes } from './routes/system/import-export'
import { importRoutes } from './routes/system/import'
import { workflowRoutes } from './routes/system/workflow'
import { abTestRoutes } from './routes/system/ab-test'
import { siteRoutes } from './routes/system/site'
import { featureFlagRoutes } from './services/feature-flags'

/** 路由注册项：[路径后缀, Hono 实例] */
interface RouteEntry {
  path: string
  router: Hono
}

/**
 * API v1 路由表
 * 路径: /api/v1/{path}
 */
export const apiV1Routes: RouteEntry[] = [
  // 内容管理
  { path: 'article', router: articleRoutes },
  { path: 'page', router: pageRoutes },
  { path: 'category', router: categoryRoutes },
  { path: 'tag', router: tagRoutes },
  { path: 'media', router: mediaRoutes },
  { path: 'comment', router: commentRoutes },
  { path: 'revision', router: revisionRoutes },
  { path: 'sku', router: skuRoutes },
  { path: 'product-attr', router: productAttrRoutes },
  { path: 'form', router: formRoutes },
  { path: 'link', router: linkRoutes },

  // 商务
  { path: 'inquiry', router: inquiryRoutes },
  { path: 'customer-service', router: customerServiceRoutes },
  { path: 'custom-model', router: customModelRoutes },
  { path: 'lottery', router: lotteryRoutes },

  // 会员
  { path: 'member', router: memberRoutes },
  { path: 'dashboard', router: dashboardRoutes },

  // 认证与用户
  { path: 'auth', router: authRoutes },
  { path: 'user', router: userRoutes },
  { path: 'two-factor-api', router: twoFactorApiRoutes },
  { path: 'oauth', router: oauthRoutes },

  // 系统
  { path: 'role', router: roleRoutes },
  { path: 'config', router: configRoutes },
  { path: 'navigation', router: navigationRoutes },
  { path: 'system', router: systemRoutes },
  { path: 'log', router: logRoutes },
  { path: 'plugin', router: pluginRoutes },
  { path: 'plugin-registry', router: pluginRegistryRoutes },
  { path: 'seo', router: seoRoutes },
  { path: 'search', router: searchRoutes },
  { path: 'translation', router: translationRoutes },
  { path: 'auto-translate', router: autoTranslateRoutes },
  { path: 'import-export', router: importExportRoutes },
  { path: 'import', router: importRoutes },
  { path: 'workflow', router: workflowRoutes },
  { path: 'ab-test', router: abTestRoutes },
  { path: 'site', router: siteRoutes },
  { path: 'feature-flag', router: featureFlagRoutes },
]
