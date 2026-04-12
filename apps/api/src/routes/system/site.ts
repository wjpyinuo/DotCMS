/**
 * 多站点路由
 *
 * GET    /api/v1/sites           — 站点列表
 * POST   /api/v1/sites           — 创建站点
 * PUT    /api/v1/sites/:slug     — 更新站点
 * DELETE /api/v1/sites/:slug     — 删除站点
 * GET    /api/v1/sites/current   — 当前站点信息
 */
export { siteRoutes, siteMiddleware } from '../../services/multi-site'
