/**
 * API v1 路由显式注册表
 *
 * 替代 module-registry.ts 的文件系统扫描，所有路由在此显式导入并注册。
 * 好处：编译期类型检查、IDE 跳转、tree-shake 友好。
 */
import type { Hono } from 'hono'

// ---- 内容管理 ----
import { articleRoutes } from './routes/article'
import { pageRoutes } from './routes/page'
import { categoryRoutes } from './routes/category'
import { tagRoutes } from './routes/tag'
import { mediaRoutes } from './routes/media'
import { commentRoutes } from './routes/comment'
import { revisionRoutes } from './routes/revision'

// ---- 认证与用户 ----
import { authRoutes } from './routes/auth'
import { userRoutes } from './routes/user'
import { twoFactorApiRoutes } from './routes/two-factor'
import { memberRoutes } from './routes/member'

// ---- 系统 ----
import { roleRoutes } from './routes/role'
import { configRoutes } from './routes/config'
import { navigationRoutes } from './routes/navigation'
import { systemRoutes } from './routes/system'
import { logRoutes } from './routes/log'
import { pluginRoutes } from './routes/plugin'

// ---- 商务 ----
import { skuRoutes } from './routes/sku'
import { productAttrRoutes } from './routes/product-attr'
import { inquiryRoutes } from './routes/inquiry'
import { formRoutes } from './routes/form'

// ---- 搜索与 SEO ----
import { searchRoutes } from './routes/search'
import { seoRoutes } from './routes/seo'
import { linkRoutes } from './routes/link'

// ---- 高级功能 ----
import { workflowRoutes } from './routes/workflow'
import { translationRoutes } from './routes/translation'
import { autoTranslateRoutes } from './routes/auto-translate'
import { importExportRoutes } from './routes/import-export'
import { importRoutes } from './routes/import'
import { dashboardRoutes } from './routes/dashboard'
import { lotteryRoutes } from './routes/lottery'
import { customerServiceRoutes } from './routes/customer-service'
import { customModelRoutes } from './routes/custom-model'
import { abTestRoutes } from './routes/ab-test'
import { pluginRegistryRoutes } from './routes/plugin-registry'
import { siteRoutes } from './routes/site'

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

  // 认证与用户
  { path: 'auth', router: authRoutes },
  { path: 'user', router: userRoutes },
  { path: 'two-factor-api', router: twoFactorApiRoutes },
  { path: 'member', router: memberRoutes },

  // 系统
  { path: 'role', router: roleRoutes },
  { path: 'config', router: configRoutes },
  { path: 'navigation', router: navigationRoutes },
  { path: 'system', router: systemRoutes },
  { path: 'log', router: logRoutes },
  { path: 'plugin', router: pluginRoutes },

  // 商务
  { path: 'sku', router: skuRoutes },
  { path: 'product-attr', router: productAttrRoutes },
  { path: 'inquiry', router: inquiryRoutes },
  { path: 'form', router: formRoutes },

  // 搜索与 SEO
  { path: 'search', router: searchRoutes },
  { path: 'seo', router: seoRoutes },
  { path: 'link', router: linkRoutes },

  // 高级功能
  { path: 'workflow', router: workflowRoutes },
  { path: 'translation', router: translationRoutes },
  { path: 'auto-translate', router: autoTranslateRoutes },
  { path: 'import-export', router: importExportRoutes },
  { path: 'import', router: importRoutes },
  { path: 'dashboard', router: dashboardRoutes },
  { path: 'lottery', router: lotteryRoutes },
  { path: 'customer-service', router: customerServiceRoutes },
  { path: 'custom-model', router: customModelRoutes },
  { path: 'ab-test', router: abTestRoutes },
  { path: 'plugin-registry', router: pluginRegistryRoutes },
  { path: 'site', router: siteRoutes },
]
