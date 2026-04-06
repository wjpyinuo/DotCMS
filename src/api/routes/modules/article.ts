/**
 * 文章路由 — CRUD + 批量操作 + 版本控制 + 多语言翻译
 * 路径相对于 /api
 */
import { Router } from 'express';
import { authGuard, requirePermission } from '../../middleware/auth.js';
import { validate, articleRules, paginationRules } from '../../middleware/validate.js';
import * as article from '../../controllers/article.controller.js';
import * as revision from '../../controllers/revision.controller.js';
import * as translation from '../../controllers/translation.controller.js';

const router = Router();

// 文章 CRUD
router.get('/articles', authGuard, paginationRules, validate, article.list);
router.get('/articles/:id', authGuard, article.detail);
router.post('/articles', authGuard, requirePermission('article:create'), articleRules.create, validate, article.create);
router.put('/articles/:id', authGuard, requirePermission('article:update'), article.update);
router.delete('/articles/:id', authGuard, requirePermission('article:delete'), article.remove);
router.post('/articles/batch', authGuard, requirePermission('article:update'), article.batch);

// 版本控制
router.get('/articles/:id/revisions', authGuard, revision.listRevisions);
router.get('/articles/:id/revisions/:version', authGuard, revision.getRevision);
router.post('/articles/:id/revisions/:version/restore', authGuard, requirePermission('article:update'), revision.restoreRevision);
router.get('/articles/:id/revisions/diff', authGuard, revision.diffRevisions);
router.delete('/articles/:id/revisions/cleanup', authGuard, requirePermission('article:delete'), revision.cleanupRevisions);

// 多语言翻译
router.get('/articles/:id/translations', authGuard, translation.listArticleTranslations);
router.get('/articles/:id/translations/:locale', translation.getArticleTranslation);
router.put('/articles/:id/translations/:locale', authGuard, requirePermission('article:update'), translation.upsertArticleTranslation);
router.delete('/articles/:id/translations/:locale', authGuard, requirePermission('article:delete'), translation.deleteArticleTranslation);

export default router;
