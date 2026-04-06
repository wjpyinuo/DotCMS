/**
 * API 路由主文件
 *
 * 组织原则：
 * 1. 公开接口（无需认证）放在最前面
 * 2. 管理接口（需要认证 + 权限）集中管理
 * 3. 所有敏感接口都有明确的权限检查
 * 4. 职责清晰：系统管理 ≠ OAuth ≠ 客服
 */
import express from 'express';
import { authGuard, optionalAuth, requirePermission } from '../middleware/auth.js';
import { strictRateLimiter } from '../../middleware/security.js';
import { validate, userRules, articleRules, categoryRules, pageRules, paginationRules } from '../middleware/validate.js';

// 控制器
import * as user from '../controllers/user.controller.js';
import * as role from '../controllers/role.controller.js';
import * as article from '../controllers/article.controller.js';
import * as category from '../controllers/category.controller.js';
import * as page from '../controllers/page.controller.js';
import * as tag from '../controllers/tag.controller.js';
import * as media from '../controllers/media.controller.js';
import * as nav from '../controllers/navigation.controller.js';
import * as link from '../controllers/link.controller.js';
import * as dashboard from '../controllers/dashboard.controller.js';
import * as config from '../controllers/config.controller.js';
import * as comment from '../controllers/comment.controller.js';
import * as inquiry from '../controllers/inquiry.controller.js';
import * as form from '../controllers/form.controller.js';
import * as productAttr from '../controllers/productAttr.controller.js';
import * as sku from '../controllers/sku.controller.js';
import * as customModel from '../controllers/customModel.controller.js';
import * as favorite from '../controllers/favorite.controller.js';
import * as importExport from '../controllers/importExport.controller.js';
import * as member from '../controllers/member.controller.js';
import * as seo from '../controllers/seo.controller.js';
import * as plugin from '../controllers/plugin.controller.js';
import * as oauth from '../controllers/oauth.controller.js';
import * as cs from '../controllers/customerService.controller.js';
import * as lottery from '../controllers/lottery.controller.js';
import * as system from '../controllers/system.controller.js';
import * as revision from '../controllers/revision.controller.js';
import * as translation from '../controllers/translation.controller.js';
import { listAvailablePlugins, searchPlugins, getPluginDetail, getInstalledPlugins } from '../../core/plugins/registry.js';
import { lotteryAntiCheat } from '../../middleware/antiCheat.js';
import { apiCache } from '../../middleware/cache.js';
import { getLogs } from '../middleware/log.js';

const router = express.Router();

// ================================================================
// 公开接口（无需认证）
// ================================================================

// 认证
router.post('/auth/login', strictRateLimiter, userRules.login, validate, user.login);
router.post('/auth/register', strictRateLimiter, userRules.create, validate, user.register);
router.post('/auth/phone-register', strictRateLimiter, oauth.phoneRegister);
router.post('/auth/phone-login', strictRateLimiter, oauth.phoneLogin);

// 短信
router.post('/sms/send', strictRateLimiter, oauth.sendCode);
router.post('/sms/verify', oauth.checkCode);

// OAuth
router.get('/oauth/providers', oauth.oauthProviders);
router.get('/oauth/:provider/url', oauth.oauthUrl);
router.get('/oauth/:provider/callback', oauth.oauthCallback);

// 分类（公开读取）
router.get('/categories', category.list);

// 标签（公开读取）
router.get('/tags', tag.list);

// 导航（公开读取）
router.get('/navigations', nav.list);

// 友情链接（公开读取）
router.get('/links', link.list);

// 评论（公开列表 + 登录创建）
router.get('/comments/article/:articleId', optionalAuth, comment.listByArticle);

// 表单提交（公开提交）
router.post('/forms/:slug/submit', strictRateLimiter, form.submit);

// 询价（公开提交）
router.post('/inquiries', strictRateLimiter, optionalAuth, inquiry.create);

// 客服（公开会话）
router.post('/customer-service/session', optionalAuth, cs.createSession);
router.post('/customer-service/session/:sessionId/message', optionalAuth, cs.sendMessage);
router.get('/customer-service/session/:sessionId/messages', optionalAuth, cs.getMessages);
router.post('/customer-service/session/:sessionId/close', optionalAuth, cs.closeSession);
router.get('/customer-service/providers', cs.providers);

// 抽奖（公开查询）
router.get('/lottery/active', apiCache(60), lottery.activeActivities);
router.get('/lottery/activities/:id', lottery.getActivity);
router.get('/lottery/activities/:activityId/winners', lottery.recentWinners);

// ================================================================
// 用户接口（需要登录）
// ================================================================

// 认证
router.get('/auth/me', authGuard, user.me);
router.put('/auth/me', authGuard, user.updateMe);
router.post('/auth/password', authGuard, user.changePassword);

// OAuth 账号
router.get('/oauth/accounts', authGuard, oauth.myAccounts);
router.delete('/oauth/:provider/unbind', authGuard, oauth.unbindSocial);

// 收藏
router.post('/favorites/toggle', authGuard, favorite.toggle);
router.get('/favorites/my', authGuard, favorite.myFavorites);
router.get('/favorites/check/:articleId', optionalAuth, favorite.check);

// 评论（登录创建）
router.post('/comments', authGuard, comment.create);

// 会员中心
router.get('/member/dashboard', authGuard, member.dashboard);
router.get('/member/profile', authGuard, member.getProfile);
router.put('/member/profile', authGuard, member.updateProfile);
router.post('/member/password', authGuard, member.changePassword);
router.get('/member/favorites', authGuard, member.myFavorites);
router.get('/member/inquiries', authGuard, member.myInquiries);
router.get('/member/points', authGuard, member.pointsHistory);
router.post('/member/checkin', authGuard, member.checkin);
router.get('/member/levels', authGuard, member.levels);
router.get('/member/messages', authGuard, member.myMessages);
router.put('/member/messages/:id/read', authGuard, member.markMessageRead);
router.put('/member/messages/read-all', authGuard, member.markAllRead);
router.get('/member/messages/unread', authGuard, member.unreadCount);

// 询价（用户查看自己的）
router.get('/inquiries/my', authGuard, inquiry.myInquiries);

// 抽奖（用户参与）
router.post('/lottery/activities/:activityId/draw', authGuard, lotteryAntiCheat(), lottery.draw);
router.get('/lottery/my-draws', authGuard, lottery.myDraws);
router.get('/lottery/my-records', authGuard, lottery.myRecords);
router.post('/lottery/records/:id/claim', authGuard, lottery.claimPrize);

// ================================================================
// 管理接口（需要认证 + 权限）
// ================================================================

// 仪表盘
router.get('/dashboard/overview', authGuard, dashboard.overview);
router.get('/dashboard/trends', authGuard, dashboard.trends);
router.get('/dashboard/system', authGuard, requirePermission('config:manage'), system.systemInfo);

// ---- 用户管理 ----
router.get('/users', authGuard, paginationRules, validate, user.list);
router.post('/users', authGuard, requirePermission('user:create'), user.create);
router.put('/users/:id', authGuard, requirePermission('user:update'), user.update);
router.delete('/users/:id', authGuard, requirePermission('user:delete'), user.remove);

// ---- 角色管理 ----
router.get('/roles', authGuard, role.list);
router.post('/roles', authGuard, requirePermission('role:create'), role.create);
router.put('/roles/:id', authGuard, requirePermission('role:update'), role.update);
router.delete('/roles/:id', authGuard, requirePermission('role:delete'), role.remove);

// ---- 文章管理 ----
router.get('/articles', authGuard, paginationRules, validate, article.list);
router.get('/articles/:id', authGuard, article.detail);
router.post('/articles', authGuard, requirePermission('article:create'), articleRules.create, validate, article.create);
router.put('/articles/:id', authGuard, requirePermission('article:update'), article.update);
router.delete('/articles/:id', authGuard, requirePermission('article:delete'), article.remove);
router.post('/articles/batch', authGuard, requirePermission('article:update'), article.batch);

// ---- 文章版本控制 ----
router.get('/articles/:id/revisions', authGuard, revision.listRevisions);
router.get('/articles/:id/revisions/:version', authGuard, revision.getRevision);
router.post('/articles/:id/revisions/:version/restore', authGuard, requirePermission('article:update'), revision.restoreRevision);
router.get('/articles/:id/revisions/diff', authGuard, revision.diffRevisions);
router.delete('/articles/:id/revisions/cleanup', authGuard, requirePermission('article:delete'), revision.cleanupRevisions);

// ---- 文章多语言翻译 ----
router.get('/articles/:id/translations', authGuard, translation.listArticleTranslations);
router.get('/articles/:id/translations/:locale', translation.getArticleTranslation);
router.put('/articles/:id/translations/:locale', authGuard, requirePermission('article:update'), translation.upsertArticleTranslation);
router.delete('/articles/:id/translations/:locale', authGuard, requirePermission('article:delete'), translation.deleteArticleTranslation);

// ---- 页面多语言翻译 ----
router.get('/pages/:id/translations/:locale', translation.getPageTranslation);
router.put('/pages/:id/translations/:locale', authGuard, requirePermission('page:update'), translation.upsertPageTranslation);

// ---- 多语言配置 ----
router.get('/locales', translation.getSupportedLocales);

// ---- 分类管理 ----
router.post('/categories', authGuard, requirePermission('category:create'), categoryRules.create, validate, category.create);
router.put('/categories/:id', authGuard, requirePermission('category:update'), category.update);
router.delete('/categories/:id', authGuard, requirePermission('category:delete'), category.remove);

// ---- 页面管理 ----
router.get('/pages', authGuard, paginationRules, validate, page.list);
router.get('/pages/:id', authGuard, page.detail);
router.post('/pages', authGuard, requirePermission('page:create'), pageRules.create, validate, page.create);
router.put('/pages/:id', authGuard, requirePermission('page:update'), page.update);
router.delete('/pages/:id', authGuard, requirePermission('page:delete'), page.remove);

// ---- 标签管理 ----
router.post('/tags', authGuard, requirePermission('tag:create'), tag.create);
router.delete('/tags/:id', authGuard, requirePermission('tag:delete'), tag.remove);

// ---- 媒体管理 ----
router.get('/media', authGuard, paginationRules, validate, media.list);
router.post('/media/upload', authGuard, media.upload.single('file'), media.uploadFile);
router.post('/media/upload/multiple', authGuard, media.upload.array('files', 20), media.uploadMultiple);
router.delete('/media/:id', authGuard, requirePermission('media:delete'), media.remove);

// ---- 导航管理 ----
router.post('/navigations', authGuard, requirePermission('navigation:manage'), nav.create);
router.put('/navigations/:id', authGuard, requirePermission('navigation:manage'), nav.update);
router.delete('/navigations/:id', authGuard, requirePermission('navigation:manage'), nav.remove);

// ---- 友情链接管理 ----
router.get('/links/all', authGuard, link.listAll);
router.post('/links', authGuard, requirePermission('link:manage'), link.create);
router.put('/links/:id', authGuard, requirePermission('link:manage'), link.update);
router.delete('/links/:id', authGuard, requirePermission('link:manage'), link.remove);

// ---- 评论管理 ----
router.get('/comments', authGuard, requirePermission('comment:manage'), comment.listAll);
router.put('/comments/:id/review', authGuard, requirePermission('comment:manage'), comment.review);
router.put('/comments/batch-review', authGuard, requirePermission('comment:manage'), comment.batchReview);
router.delete('/comments/:id', authGuard, requirePermission('comment:delete'), comment.remove);

// ---- 询价管理 ----
router.get('/inquiries', authGuard, requirePermission('inquiry:manage'), inquiry.list);
router.get('/inquiries/:id', authGuard, requirePermission('inquiry:manage'), inquiry.detail);
router.put('/inquiries/:id/reply', authGuard, requirePermission('inquiry:manage'), inquiry.reply);
router.delete('/inquiries/:id', authGuard, requirePermission('inquiry:manage'), inquiry.remove);

// ---- 表单管理 ----
router.get('/forms', authGuard, requirePermission('form:manage'), form.list);
router.get('/forms/:id', authGuard, requirePermission('form:manage'), form.detail);
router.post('/forms', authGuard, requirePermission('form:manage'), form.create);
router.put('/forms/:id', authGuard, requirePermission('form:manage'), form.update);
router.delete('/forms/:id', authGuard, requirePermission('form:manage'), form.remove);
router.get('/forms/:id/submissions', authGuard, requirePermission('form:manage'), form.submissions);
router.put('/forms/submissions/:id/read', authGuard, requirePermission('form:manage'), form.markRead);
router.get('/forms/:id/export', authGuard, requirePermission('form:manage'), form.exportSubmissions);

// ---- 产品属性 ----
router.get('/product-attributes', productAttr.list);
router.post('/product-attributes', authGuard, requirePermission('product:manage'), productAttr.create);
router.put('/product-attributes/:id', authGuard, requirePermission('product:manage'), productAttr.update);
router.delete('/product-attributes/:id', authGuard, requirePermission('product:manage'), productAttr.remove);

// ---- 产品SKU ----
router.get('/products/:articleId/skus', sku.list);
router.put('/products/:articleId/skus', authGuard, requirePermission('product:manage'), sku.batchUpdate);
router.put('/products/skus/:id/stock', authGuard, requirePermission('product:manage'), sku.updateStock);
router.delete('/products/skus/:id', authGuard, requirePermission('product:manage'), sku.remove);

// ---- 自定义内容模型 ----
router.get('/content-models', authGuard, requirePermission('model:manage'), customModel.listModels);
router.post('/content-models', authGuard, requirePermission('model:manage'), customModel.createModel);
router.put('/content-models/:id', authGuard, requirePermission('model:manage'), customModel.updateModel);
router.delete('/content-models/:id', authGuard, requirePermission('model:manage'), customModel.removeModel);
router.get('/content-models/:modelId/fields', authGuard, requirePermission('model:manage'), customModel.listFields);
router.post('/content-models/:modelId/fields', authGuard, requirePermission('model:manage'), customModel.createField);
router.put('/content-models/:modelId/fields/batch', authGuard, requirePermission('model:manage'), customModel.batchUpdateFields);
router.delete('/content-models/fields/:id', authGuard, requirePermission('model:manage'), customModel.removeField);
router.get('/content-models/:modelId/entries', authGuard, customModel.listEntries);
router.post('/content-models/:modelId/entries', authGuard, customModel.createEntry);
router.put('/content-entries/:id', authGuard, customModel.updateEntry);
router.delete('/content-entries/:id', authGuard, customModel.removeEntry);

// ---- 数据导入导出 ----
router.get('/export/articles', authGuard, requirePermission('article:read'), importExport.exportArticles);
router.post('/import/articles', authGuard, requirePermission('article:create'), importExport.importArticles);
router.get('/export/categories', authGuard, requirePermission('category:read'), importExport.exportCategories);
router.get('/export/users', authGuard, requirePermission('user:read'), importExport.exportUsers);

// ---- 系统配置 ----
router.get('/config', authGuard, config.getAll);
router.put('/config', authGuard, requirePermission('config:manage'), config.update);
router.get('/config/domains', authGuard, requirePermission('config:manage'), config.domainList);
router.post('/config/domains', authGuard, requirePermission('config:manage'), config.addDomainHandler);
router.delete('/config/domains/:id', authGuard, requirePermission('config:manage'), config.removeDomainHandler);

// ---- SEO 管理 ----
router.get('/seo/redirects', authGuard, requirePermission('seo:manage'), seo.listRedirects);
router.post('/seo/redirects', authGuard, requirePermission('seo:manage'), seo.createRedirect);
router.put('/seo/redirects/:id', authGuard, requirePermission('seo:manage'), seo.updateRedirect);
router.delete('/seo/redirects/:id', authGuard, requirePermission('seo:manage'), seo.removeRedirect);

// ---- 插件管理 ----
router.get('/plugins', authGuard, requirePermission('plugin:manage'), plugin.listPlugins);
router.put('/plugins/:id/toggle', authGuard, requirePermission('plugin:manage'), plugin.togglePlugin);
router.put('/plugins/:id/config', authGuard, requirePermission('plugin:manage'), plugin.updatePluginConfig);
router.delete('/plugins/:id', authGuard, requirePermission('plugin:manage'), plugin.removePlugin);

// ---- Webhook 管理 ----
router.get('/webhooks', authGuard, requirePermission('plugin:manage'), plugin.listWebhooks);
router.post('/webhooks', authGuard, requirePermission('plugin:manage'), plugin.createWebhook);
router.put('/webhooks/:id', authGuard, requirePermission('plugin:manage'), plugin.updateWebhook);
router.delete('/webhooks/:id', authGuard, requirePermission('plugin:manage'), plugin.removeWebhook);
router.post('/webhooks/:id/test', authGuard, requirePermission('plugin:manage'), plugin.testWebhook);

// ---- 客服管理 ----
router.get('/customer-service/sessions', authGuard, requirePermission('cs:manage'), cs.listSessions);
router.get('/customer-service/sessions/:id', authGuard, requirePermission('cs:manage'), cs.getSession);
router.post('/customer-service/sessions/:sessionId/agent-reply', authGuard, requirePermission('cs:manage'), cs.agentReply);
router.put('/customer-service/sessions/:sessionId/ai-config', authGuard, requirePermission('cs:manage'), cs.setAiProvider);
router.get('/customer-service/stats', authGuard, requirePermission('cs:manage'), cs.stats);

// ---- 抽奖管理 ----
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

// ---- 内容关联 ----
router.get('/relations/:type/:id', authGuard, async (req, res) => {
  const prisma = (await import('../../database/prisma/client.js')).default;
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
  const prisma = (await import('../../database/prisma/client.js')).default;
  const { sourceType, sourceId, targetType, targetId, relationType } = req.body;
  const relation = await prisma.contentRelation.create({
    data: { sourceType, sourceId, targetType, targetId, relationType: relationType ?? 'related' },
  });
  res.json({ code: 201, message: '关联已创建', data: relation });
});
router.delete('/relations/:id', authGuard, requirePermission('article:update'), async (req, res) => {
  const prisma = (await import('../../database/prisma/client.js')).default;
  await prisma.contentRelation.delete({ where: { id: req.params.id } });
  res.json({ code: 200, message: '关联已删除' });
});

// ---- 操作日志 ----
router.get('/logs', authGuard, requirePermission('log:view'), getLogs);

export { router as apiRouter };
