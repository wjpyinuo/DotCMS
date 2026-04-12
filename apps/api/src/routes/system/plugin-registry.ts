/**
 * 插件市场路由 — 插件发现/安装/管理
 *
 * GET  /api/v1/plugin-registry           — 插件列表
 * GET  /api/v1/plugin-registry/:slug     — 插件详情
 * POST /api/v1/plugin-registry/install   — 安装
 * POST /api/v1/plugin-registry/uninstall — 卸载
 * POST /api/v1/plugin-registry/toggle    — 启用/禁用
 */
export { pluginRegistryRoutes } from '../../services/plugin-registry'
