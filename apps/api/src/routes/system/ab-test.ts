/**
 * A/B 测试路由
 *
 * GET    /api/v1/ab-tests                — 实验列表
 * POST   /api/v1/ab-tests                — 创建实验
 * POST   /api/v1/ab-tests/:slug/start    — 启动
 * POST   /api/v1/ab-tests/:slug/stop     — 结束
 * GET    /api/v1/ab-tests/variant/:slug  — 前端获取随机变体
 * POST   /api/v1/ab-tests/event          — 记录展示/转化
 * GET    /api/v1/ab-tests/:slug/results  — 查看结果
 * DELETE /api/v1/ab-tests/:slug          — 删除
 */
export { abTestRoutes } from '../../services/ab-test'
