/**
 * 系统路由 — 客服/抽奖/SEO/插件/配置/日志/内容关联
 * 路径相对于 /api
 */
import { Router } from 'express';
import { authGuard, optionalAuth, requirePermission } from '../../middleware/auth.js';
import * as cs from '../../controllers/customerService.controller.js';
import * as lottery from '../../controllers/lottery.controller.js';
import * as seo from '../../controllers/seo.controller.js';
import * as plugin from '../../controllers/plugin.controller.js';
import * as system from '../../controllers/system.controller.js';
import * as config from '../../controllers/config.controller.js';
import * as oauth from '../../controllers/oauth.controller.js';
import * as dashboard from '../../controllers/dashboard.controller.js';
import { lotteryAntiCheat } from '../../../middleware/antiCheat.js';
import { apiCache } from '../../../middleware/cache.js';
import { listAvailablePlugins, searchPlugins, getPluginDetail, getInstalledPlugins } from '../../../core/plugins/registry.js';
import { getLogs } from '../../middleware/log.js';
import prisma from '../../../database/prisma/client.js';

const router = Router();

// ---- 仪表盘 ----
router.get('/dashboard/overview', authGuard, dashboard.overview);
router.get('/dashboard/trends', authGuard, dashboard.trends);
router.get('/dashboard/system', authGuard, requirePermission('config:manage'), system.systemInfo);

// ---- 配置 ----
router.get('/config', authGuard, config.getAll);
router.put('/config', authGuard, requirePermission('config:manage'), config.update);
router.get('/config/domains', authGuard, requirePermission('config:manage'), config.domainList);
router.post('/config/domains', authGuard, requirePermission('config:manage'), config.addDomainHandler);
router.delete('/config/domains/:id', authGuard, requirePermission('config:manage'), config.removeDomainHandler);

// ---- SEO ----
router.get('/seo/redirects', authGuard, requirePermission('seo:manage'), seo.listRedirects);
router.post('/seo/redirects', authGuard, requirePermission('seo:manage'), seo.createRedirect);
router.put('/seo/redirects/:id', authGuard, requirePermission('seo:manage'), seo.updateRedirect);
router.delete('/seo/redirects/:id', authGuard, requirePermission('seo:manage'), seo.removeRedirect);

// ---- 插件 ----
router.get('/plugins', authGuard, requirePermission('plugin:manage'), plugin.listPlugins);
router.put('/plugins/:id/toggle', authGuard, requirePermission('plugin:manage'), plugin.togglePlugin);
router.put('/plugins/:id/config', authGuard, requirePermission('plugin:manage'), plugin.updatePluginConfig);
router.delete('/plugins/:id', authGuard, requirePermission('plugin:manage'), plugin.removePlugin);

// ---- Webhook ----
router.get('/webhooks', authGuard, requirePermission('plugin:manage'), plugin.listWebhooks);
router.post('/webhooks', authGuard, requirePermission('plugin:manage'), plugin.createWebhook);
router.put('/webhooks/:id', authGuard, requirePermission('plugin:manage'), plugin.updateWebhook);
router.delete('/webhooks/:id', authGuard, requirePermission('plugin:manage'), plugin.removeWebhook);
router.post('/webhooks/:id/test', authGuard, requirePermission('plugin:manage'), plugin.testWebhook);

// ---- 插件市场 ----
router.get('/marketplace/plugins', authGuard, requirePermission('plugin:manage'), (req, res) => {
  const query = req.query.q;
  const plugins = query ? searchPlugins(String(query)) : listAvailablePlugins();
  res.json({ code: 200, message: 'success', data: plugins });
});
router.get('/marketplace/plugins/:slug', authGuard, requirePermission('plugin:manage'), (req, res) => {
  const detail = getPluginDetail(req.params.slug);
  if (!detail) return res.status(404).json({ code: 404, message: '插件不存在' });
  res.json({ code: 200, data: detail });
});
router.get('/marketplace/installed', authGuard, requirePermission('plugin:manage'), (_req, res) => {
  res.json({ code: 200, data: getInstalledPlugins() });
});

// ---- 客服 ----
router.post('/customer-service/session', optionalAuth, cs.createSession);
router.post('/customer-service/session/:sessionId/message', optionalAuth, cs.sendMessage);
router.get('/customer-service/session/:sessionId/messages', optionalAuth, cs.getMessages);
router.post('/customer-service/session/:sessionId/close', optionalAuth, cs.closeSession);
router.get('/customer-service/providers', cs.providers);
router.get('/customer-service/sessions', authGuard, requirePermission('cs:manage'), cs.listSessions);
router.get('/customer-service/sessions/:id', authGuard, requirePermission('cs:manage'), cs.getSession);
router.post('/customer-service/sessions/:sessionId/agent-reply', authGuard, requirePermission('cs:manage'), cs.agentReply);
router.put('/customer-service/sessions/:sessionId/ai-config', authGuard, requirePermission('cs:manage'), cs.setAiProvider);
router.get('/customer-service/stats', authGuard, requirePermission('cs:manage'), cs.stats);

// ---- 抽奖 ----
router.get('/lottery/active', apiCache(60), lottery.activeActivities);
router.get('/lottery/activities/:id', lottery.getActivity);
router.get('/lottery/activities/:activityId/winners', lottery.recentWinners);
router.post('/lottery/activities/:activityId/draw', authGuard, lotteryAntiCheat(), lottery.draw);
router.get('/lottery/my-draws', authGuard, lottery.myDraws);
router.get('/lottery/my-records', authGuard, lottery.myRecords);
router.post('/lottery/records/:id/claim', authGuard, lottery.claimPrize);
router.get('/lottery/admin/activities', authGuard, requirePermission('lottery:manage'), lottery.listActivities);
router.post('/lottery/admin/activities', authGuard, requirePermission('lottery:manage'), lottery.createActivity);
router.put('/lottery/admin/activities/:id', authGuard, requirePermission('lottery:manage'), lottery.updateActivity);
router.delete('/lottery/admin/activities/:id', authGuard, requirePermission('lottery:manage'), lottery.removeActivity);
router.get('/lottery/admin/activities/:activityId/stats', authGuard, requirePermission('lottery:manage'), lottery.activityStats);
router.get('/lottery/admin/activities/:activityId/prizes', authGuard, requirePermission('lottery:manage'), lottery.listPrizes);
router.post('/lottery/admin/activities/:activityId/prizes', authGuard, requirePermission('lottery:manage'), lottery.createPrize);
router.put('/lottery/admin/prizes/:id', authGuard, requirePermission('lottery:manage'), lottery.updatePrize);
router.delete('/lottery/admin/prizes/:id', authGuard, requirePermission('lottery:manage'), lottery.removePrize);
router.get('/lottery/admin/activities/:activityId/records', authGuard, requirePermission('lottery:manage'), lottery.activityRecords);
router.put('/lottery/admin/records/:id/deliver', authGuard, requirePermission('lottery:manage'), lottery.deliverPrize);

// ---- 短信管理 ----
router.get('/sms/logs', authGuard, requirePermission('log:view'), oauth.smsLogList);
router.get('/sms/templates', authGuard, requirePermission('config:manage'), oauth.smsTemplateList);

// ---- 系统管理 ----
router.get('/system/cleanup/jobs', authGuard, requirePermission('config:manage'), system.cleanupList);
router.post('/system/cleanup/run-all', authGuard, requirePermission('config:manage'), system.cleanupAll);
router.post('/system/cleanup/:job', authGuard, requirePermission('config:manage'), system.cleanupSingle);

// ---- 内容关联 ----
router.get('/relations/:type/:id', authGuard, async (req, res) => {
  const relations = await prisma.contentRelation.findMany({
    where: {
      OR: [
        { sourceType: req.params.type, sourceId: req.params.id },
        { targetType: req.params.type, targetId: req.params.id },
      ],
    },
    orderBy: { sortOrder: 'asc' },
  });
  res.json({ code: 200, data: relations });
});
router.post('/relations', authGuard, requirePermission('article:update'), async (req, res) => {
  const { sourceType, sourceId, targetType, targetId, relationType } = req.body;
  const relation = await prisma.contentRelation.create({
    data: { sourceType, sourceId, targetType, targetId, relationType: relationType ?? 'related' },
  });
  res.json({ code: 201, message: '关联已创建', data: relation });
});
router.delete('/relations/:id', authGuard, requirePermission('article:update'), async (req, res) => {
  await prisma.contentRelation.delete({ where: { id: req.params.id } });
  res.json({ code: 200, message: '关联已删除' });
});

// ---- 操作日志 ----
router.get('/logs', authGuard, requirePermission('log:view'), getLogs);

export default router;
