// 主路由 - 汇集所有 API 路由（P2 完整版）
import express from 'express';
import { authGuard, optionalAuth, requirePermission } from '../middleware/auth.js';
import { validate, userRules, articleRules, categoryRules, pageRules, paginationRules } from '../middleware/validate.js';
import { getLogs } from '../middleware/log.js';
import rateLimit from 'express-rate-limit';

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
import { lotteryAntiCheat } from '../../middleware/antiCheat.js';
import { apiCache } from '../../middleware/cache.js';
import { installerRouter } from '../../core/installer/index.js';

const router = express.Router();

// 公开接口限流（防刷）
const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { code: 429, message: '操作过于频繁，请稍后再试' },
});

// ========== 安装向导 ==========
router.use('/install', installerRouter);

// ========== 认证 ==========
router.post('/auth/login', publicLimiter, userRules.login, validate, user.login);
router.post('/auth/register', publicLimiter, userRules.create, validate, user.register);
router.get('/auth/me', authGuard, user.me);
router.put('/auth/me', authGuard, user.updateMe);
router.post('/auth/password', authGuard, user.changePassword);

// ========== 仪表盘 ==========
router.get('/dashboard/overview', authGuard, dashboard.overview);
router.get('/dashboard/trends', authGuard, dashboard.trends);
router.get('/dashboard/system', authGuard, dashboard.systemInfo);

// ========== 用户管理 ==========
router.get('/users', authGuard, paginationRules, validate, user.list);
router.post('/users', authGuard, requirePermission('user:create'), userRules.create, validate, user.create);
router.put('/users/:id', authGuard, requirePermission('user:update'), user.update);
router.delete('/users/:id', authGuard, requirePermission('user:delete'), user.remove);

// ========== 角色管理 ==========
router.get('/roles', authGuard, role.list);
router.post('/roles', authGuard, requirePermission('role:create'), role.create);
router.put('/roles/:id', authGuard, requirePermission('role:update'), role.update);
router.delete('/roles/:id', authGuard, requirePermission('role:delete'), role.remove);

// ========== 文章管理 ==========
router.get('/articles', authGuard, paginationRules, validate, article.list);
router.get('/articles/:id', authGuard, article.detail);
router.post('/articles', authGuard, requirePermission('article:create'), articleRules.create, validate, article.create);
router.put('/articles/:id', authGuard, requirePermission('article:update'), article.update);
router.delete('/articles/:id', authGuard, requirePermission('article:delete'), article.remove);
router.post('/articles/batch', authGuard, requirePermission('article:update'), article.batch);

// ========== 分类管理 ==========
router.get('/categories', category.list);
router.post('/categories', authGuard, requirePermission('category:create'), categoryRules.create, validate, category.create);
router.put('/categories/:id', authGuard, requirePermission('category:update'), category.update);
router.delete('/categories/:id', authGuard, requirePermission('category:delete'), category.remove);

// ========== 页面管理 ==========
router.get('/pages', authGuard, paginationRules, validate, page.list);
router.get('/pages/:id', authGuard, page.detail);
router.post('/pages', authGuard, requirePermission('page:create'), pageRules.create, validate, page.create);
router.put('/pages/:id', authGuard, requirePermission('page:update'), page.update);
router.delete('/pages/:id', authGuard, requirePermission('page:delete'), page.remove);

// ========== 标签管理 ==========
router.get('/tags', tag.list);
router.post('/tags', authGuard, requirePermission('tag:create'), tag.create);
router.delete('/tags/:id', authGuard, requirePermission('tag:delete'), tag.remove);

// ========== 媒体管理 ==========
router.get('/media', authGuard, paginationRules, validate, media.list);
router.post('/media/upload', authGuard, media.upload.single('file'), media.uploadFile);
router.post('/media/upload/multiple', authGuard, media.upload.array('files', 20), media.uploadMultiple);
router.delete('/media/:id', authGuard, requirePermission('media:delete'), media.remove);

// ========== 导航菜单 ==========
router.get('/navigations', nav.list);
router.post('/navigations', authGuard, requirePermission('navigation:manage'), nav.create);
router.put('/navigations/:id', authGuard, requirePermission('navigation:manage'), nav.update);
router.delete('/navigations/:id', authGuard, requirePermission('navigation:manage'), nav.remove);

// ========== 友情链接 ==========
router.get('/links', link.list);
router.get('/links/all', authGuard, link.listAll);
router.post('/links', authGuard, requirePermission('link:manage'), link.create);
router.put('/links/:id', authGuard, requirePermission('link:manage'), link.update);
router.delete('/links/:id', authGuard, requirePermission('link:manage'), link.remove);

// ========== 评论管理 ==========
router.get('/comments', authGuard, comment.listAll);
router.get('/comments/article/:articleId', optionalAuth, comment.listByArticle);
router.post('/comments', publicLimiter, optionalAuth, comment.create);
router.put('/comments/:id/review', authGuard, requirePermission('comment:manage'), comment.review);
router.put('/comments/batch-review', authGuard, requirePermission('comment:manage'), comment.batchReview);
router.delete('/comments/:id', authGuard, requirePermission('comment:delete'), comment.remove);

// ========== 询价管理 ==========
router.post('/inquiries', publicLimiter, optionalAuth, inquiry.create);
router.get('/inquiries', authGuard, inquiry.list);
router.get('/inquiries/my', authGuard, inquiry.myInquiries);
router.get('/inquiries/:id', authGuard, inquiry.detail);
router.put('/inquiries/:id/reply', authGuard, inquiry.reply);
router.delete('/inquiries/:id', authGuard, inquiry.remove);

// ========== 表单系统 ==========
router.get('/forms', authGuard, form.list);
router.get('/forms/:id', authGuard, form.detail);
router.post('/forms', authGuard, form.create);
router.put('/forms/:id', authGuard, form.update);
router.delete('/forms/:id', authGuard, form.remove);
router.post('/forms/:slug/submit', publicLimiter, form.submit);
router.get('/forms/:id/submissions', authGuard, form.submissions);
router.put('/forms/submissions/:id/read', authGuard, form.markRead);
router.get('/forms/:id/export', authGuard, form.exportSubmissions);

// ========== 产品属性 ==========
router.get('/product-attributes', productAttr.list);
router.post('/product-attributes', authGuard, productAttr.create);
router.put('/product-attributes/:id', authGuard, productAttr.update);
router.delete('/product-attributes/:id', authGuard, productAttr.remove);

// ========== 产品SKU ==========
router.get('/products/:articleId/skus', sku.list);
router.put('/products/:articleId/skus', authGuard, sku.batchUpdate);
router.put('/products/skus/:id/stock', authGuard, sku.updateStock);
router.delete('/products/skus/:id', authGuard, sku.remove);

// ========== 自定义内容模型 ==========
router.get('/content-models', authGuard, customModel.listModels);
router.post('/content-models', authGuard, customModel.createModel);
router.put('/content-models/:id', authGuard, customModel.updateModel);
router.delete('/content-models/:id', authGuard, customModel.removeModel);

router.get('/content-models/:modelId/fields', authGuard, customModel.listFields);
router.post('/content-models/:modelId/fields', authGuard, customModel.createField);
router.put('/content-models/:modelId/fields/batch', authGuard, customModel.batchUpdateFields);
router.delete('/content-models/fields/:id', authGuard, customModel.removeField);

router.get('/content-models/:modelId/entries', authGuard, customModel.listEntries);
router.post('/content-models/:modelId/entries', authGuard, customModel.createEntry);
router.put('/content-entries/:id', authGuard, customModel.updateEntry);
router.delete('/content-entries/:id', authGuard, customModel.removeEntry);

// ========== 收藏 ==========
router.post('/favorites/toggle', authGuard, favorite.toggle);
router.get('/favorites/my', authGuard, favorite.myFavorites);
router.get('/favorites/check/:articleId', optionalAuth, favorite.check);

// ========== 数据导入导出 ==========
router.get('/export/articles', authGuard, importExport.exportArticles);
router.post('/import/articles', authGuard, importExport.importArticles);
router.get('/export/categories', authGuard, importExport.exportCategories);
router.get('/export/users', authGuard, importExport.exportUsers);

// ========== 系统配置 ==========
router.get('/config', authGuard, config.getAll);
router.put('/config', authGuard, requirePermission('config:manage'), config.update);
router.get('/config/domains', authGuard, config.domainList);
router.post('/config/domains', authGuard, requirePermission('config:manage'), config.addDomainHandler);
router.delete('/config/domains/:id', authGuard, requirePermission('config:manage'), config.removeDomainHandler);

// ========== 会员中心 ==========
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

// ========== SEO 重定向 ==========
router.get('/seo/redirects', authGuard, seo.listRedirects);
router.post('/seo/redirects', authGuard, seo.createRedirect);
router.put('/seo/redirects/:id', authGuard, seo.updateRedirect);
router.delete('/seo/redirects/:id', authGuard, seo.removeRedirect);

// ========== 插件管理 ==========
router.get('/plugins', authGuard, plugin.listPlugins);
router.put('/plugins/:id/toggle', authGuard, plugin.togglePlugin);
router.put('/plugins/:id/config', authGuard, plugin.updatePluginConfig);
router.delete('/plugins/:id', authGuard, plugin.removePlugin);

// ========== Webhook 管理 ==========
router.get('/webhooks', authGuard, plugin.listWebhooks);
router.post('/webhooks', authGuard, plugin.createWebhook);
router.put('/webhooks/:id', authGuard, plugin.updateWebhook);
router.delete('/webhooks/:id', authGuard, plugin.removeWebhook);
router.post('/webhooks/:id/test', authGuard, plugin.testWebhook);

// ========== 第三方登录 ==========
router.get('/oauth/providers', oauth.oauthProviders);
router.get('/oauth/:provider/url', oauth.oauthUrl);
router.get('/oauth/:provider/callback', oauth.oauthCallback);
router.get('/oauth/accounts', authGuard, oauth.myAccounts);
router.delete('/oauth/:provider/unbind', authGuard, oauth.unbindSocial);

// ========== 短信接口 ==========
router.post('/sms/send', publicLimiter, oauth.sendCode);
router.post('/sms/verify', oauth.checkCode);
router.post('/auth/phone-register', publicLimiter, oauth.phoneRegister);
router.post('/auth/phone-login', publicLimiter, oauth.phoneLogin);
router.get('/sms/logs', authGuard, requirePermission('log:view'), oauth.smsLogList);
router.get('/sms/templates', authGuard, oauth.smsTemplateList);

// ========== 清理任务 ==========
router.get('/cleanup/jobs', authGuard, oauth.cleanupList);
router.post('/cleanup/run-all', authGuard, requirePermission('config:manage'), oauth.cleanupAll);
router.post('/cleanup/:job', authGuard, requirePermission('config:manage'), oauth.cleanupSingle);

// ========== 操作日志 ==========
router.get('/logs', authGuard, requirePermission('log:view'), getLogs);

// ========== 在线客服 ==========
router.post('/customer-service/session', optionalAuth, cs.createSession);
router.post('/customer-service/session/:sessionId/message', optionalAuth, cs.sendMessage);
router.get('/customer-service/session/:sessionId/messages', optionalAuth, cs.getMessages);
router.post('/customer-service/session/:sessionId/close', optionalAuth, cs.closeSession);
router.get('/customer-service/providers', cs.providers);

// 后台客服管理
router.get('/customer-service/sessions', authGuard, cs.listSessions);
router.get('/customer-service/sessions/:id', authGuard, cs.getSession);
router.post('/customer-service/sessions/:sessionId/agent-reply', authGuard, cs.agentReply);
router.put('/customer-service/sessions/:sessionId/ai-config', authGuard, cs.setAiProvider);
router.get('/customer-service/stats', authGuard, cs.stats);

// ========== 抽奖系统 ==========
// 前台
router.get('/lottery/active', apiCache(60), lottery.activeActivities);
router.get('/lottery/activities/:id', lottery.getActivity);
router.post('/lottery/activities/:activityId/draw', authGuard, lotteryAntiCheat(), lottery.draw);
router.get('/lottery/my-draws', authGuard, lottery.myDraws);
router.get('/lottery/my-records', authGuard, lottery.myRecords);
router.post('/lottery/records/:id/claim', authGuard, lottery.claimPrize);
router.get('/lottery/activities/:activityId/winners', lottery.recentWinners);

// 后台活动管理
router.get('/lottery/admin/activities', authGuard, lottery.listActivities);
router.post('/lottery/admin/activities', authGuard, lottery.createActivity);
router.put('/lottery/admin/activities/:id', authGuard, lottery.updateActivity);
router.delete('/lottery/admin/activities/:id', authGuard, lottery.removeActivity);
router.get('/lottery/admin/activities/:activityId/stats', authGuard, lottery.activityStats);

// 后台奖品管理
router.get('/lottery/admin/activities/:activityId/prizes', authGuard, lottery.listPrizes);
router.post('/lottery/admin/activities/:activityId/prizes', authGuard, lottery.createPrize);
router.put('/lottery/admin/prizes/:id', authGuard, lottery.updatePrize);
router.delete('/lottery/admin/prizes/:id', authGuard, lottery.removePrize);

// 后台中奖记录
router.get('/lottery/admin/activities/:activityId/records', authGuard, lottery.activityRecords);
router.put('/lottery/admin/records/:id/deliver', authGuard, lottery.deliverPrize);

export { router as apiRouter };
