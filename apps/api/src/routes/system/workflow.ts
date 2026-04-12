/**
 * 工作流路由 — 文章审核流程
 *
 * POST /api/v1/workflow/submit    — 提交审核
 * POST /api/v1/workflow/approve   — 审核通过
 * POST /api/v1/workflow/reject    — 审核驳回
 * GET  /api/v1/workflow/pending   — 待审核列表
 * GET  /api/v1/workflow/logs      — 审核日志
 *
 * 文章状态: 0=草稿, 1=已发布, 2=待审核, 3=已驳回
 */
export { workflowRoutes } from '../../services/workflow'
