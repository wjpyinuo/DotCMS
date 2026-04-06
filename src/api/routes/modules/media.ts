/**
 * 媒体/评论/表单/询价/导入导出路由
 * 路径相对于 /api
 */
import { Router } from 'express';
import { authGuard, optionalAuth, requirePermission } from '../../middleware/auth.js';
import { validate, paginationRules } from '../../middleware/validate.js';
import { strictRateLimiter } from '../../../middleware/security.js';
import * as media from '../../controllers/media.controller.js';
import * as comment from '../../controllers/comment.controller.js';
import * as form from '../../controllers/form.controller.js';
import * as inquiry from '../../controllers/inquiry.controller.js';
import * as importExport from '../../controllers/importExport.controller.js';

const router = Router();

// ---- 媒体 ----
router.get('/media', authGuard, paginationRules, validate, media.list);
router.post('/media/upload', authGuard, media.upload.single('file'), media.uploadFile);
router.post('/media/upload/multiple', authGuard, media.upload.array('files', 20), media.uploadMultiple);
router.delete('/media/:id', authGuard, requirePermission('media:delete'), media.remove);

// ---- 评论 ----
router.get('/comments/article/:articleId', optionalAuth, comment.listByArticle);
router.post('/comments', authGuard, comment.create);
router.get('/comments', authGuard, requirePermission('comment:manage'), comment.listAll);
router.put('/comments/:id/review', authGuard, requirePermission('comment:manage'), comment.review);
router.put('/comments/batch-review', authGuard, requirePermission('comment:manage'), comment.batchReview);
router.delete('/comments/:id', authGuard, requirePermission('comment:delete'), comment.remove);

// ---- 表单 ----
router.post('/forms/:slug/submit', strictRateLimiter, form.submit);
router.get('/forms', authGuard, requirePermission('form:manage'), form.list);
router.get('/forms/:id', authGuard, requirePermission('form:manage'), form.detail);
router.post('/forms', authGuard, requirePermission('form:manage'), form.create);
router.put('/forms/:id', authGuard, requirePermission('form:manage'), form.update);
router.delete('/forms/:id', authGuard, requirePermission('form:manage'), form.remove);
router.get('/forms/:id/submissions', authGuard, requirePermission('form:manage'), form.submissions);
router.put('/forms/submissions/:id/read', authGuard, requirePermission('form:manage'), form.markRead);
router.get('/forms/:id/export', authGuard, requirePermission('form:manage'), form.exportSubmissions);

// ---- 询价 ----
router.post('/inquiries', strictRateLimiter, optionalAuth, inquiry.create);
router.get('/inquiries/my', authGuard, inquiry.myInquiries);
router.get('/inquiries', authGuard, requirePermission('inquiry:manage'), inquiry.list);
router.get('/inquiries/:id', authGuard, requirePermission('inquiry:manage'), inquiry.detail);
router.put('/inquiries/:id/reply', authGuard, requirePermission('inquiry:manage'), inquiry.reply);
router.delete('/inquiries/:id', authGuard, requirePermission('inquiry:manage'), inquiry.remove);

// ---- 数据导入导出 ----
router.get('/export/articles', authGuard, requirePermission('article:read'), importExport.exportArticles);
router.post('/import/articles', authGuard, requirePermission('article:create'), importExport.importArticles);
router.get('/export/categories', authGuard, requirePermission('category:read'), importExport.exportCategories);
router.get('/export/users', authGuard, requirePermission('user:read'), importExport.exportUsers);

export default router;
