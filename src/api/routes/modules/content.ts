/**
 * 内容路由 — 分类/标签/页面/导航/友情链接/多语言
 * 路径相对于 /api
 */
import { Router } from 'express';
import { authGuard, requirePermission } from '../../middleware/auth.js';
import { validate, categoryRules, pageRules, paginationRules } from '../../middleware/validate.js';
import * as category from '../../controllers/category.controller.js';
import * as tag from '../../controllers/tag.controller.js';
import * as page from '../../controllers/page.controller.js';
import * as nav from '../../controllers/navigation.controller.js';
import * as link from '../../controllers/link.controller.js';
import * as translation from '../../controllers/translation.controller.js';

const router = Router();

// ---- 分类 ----
router.get('/categories', category.list);
router.post('/categories', authGuard, requirePermission('category:create'), categoryRules.create, validate, category.create);
router.put('/categories/:id', authGuard, requirePermission('category:update'), category.update);
router.delete('/categories/:id', authGuard, requirePermission('category:delete'), category.remove);

// ---- 标签 ----
router.get('/tags', tag.list);
router.post('/tags', authGuard, requirePermission('tag:create'), tag.create);
router.delete('/tags/:id', authGuard, requirePermission('tag:delete'), tag.remove);

// ---- 页面 ----
router.get('/pages', authGuard, paginationRules, validate, page.list);
router.get('/pages/:id', authGuard, page.detail);
router.post('/pages', authGuard, requirePermission('page:create'), pageRules.create, validate, page.create);
router.put('/pages/:id', authGuard, requirePermission('page:update'), page.update);
router.delete('/pages/:id', authGuard, requirePermission('page:delete'), page.remove);

// 页面多语言
router.get('/pages/:id/translations/:locale', translation.getPageTranslation);
router.put('/pages/:id/translations/:locale', authGuard, requirePermission('page:update'), translation.upsertPageTranslation);

// 多语言配置
router.get('/locales', translation.getSupportedLocales);

// ---- 导航 ----
router.get('/navigations', nav.list);
router.post('/navigations', authGuard, requirePermission('navigation:manage'), nav.create);
router.put('/navigations/:id', authGuard, requirePermission('navigation:manage'), nav.update);
router.delete('/navigations/:id', authGuard, requirePermission('navigation:manage'), nav.remove);

// ---- 友情链接 ----
router.get('/links', link.list);
router.get('/links/all', authGuard, link.listAll);
router.post('/links', authGuard, requirePermission('link:manage'), link.create);
router.put('/links/:id', authGuard, requirePermission('link:manage'), link.update);
router.delete('/links/:id', authGuard, requirePermission('link:manage'), link.remove);

export default router;
