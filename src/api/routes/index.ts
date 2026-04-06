/**
 * API 路由主文件 — 模块化版本
 *
 * 按业务域拆分为独立模块，主文件只负责聚合注册
 * 所有模块路径定义相对于 /api（由 app.ts 中 app.use('/api', apiRouter) 挂载）
 */
import { Router } from 'express';

import authRoutes from './modules/auth.js';
import oauthRoutes from './modules/oauth.js';
import articleRoutes from './modules/article.js';
import userRoutes from './modules/user.js';
import contentRoutes from './modules/content.js';
import mediaRoutes from './modules/media.js';
import productRoutes from './modules/product.js';
import memberRoutes from './modules/member.js';
import systemRoutes from './modules/system.js';

const router = Router();

// 所有子模块路由已包含完整路径前缀，直接 use 即可
// 注意：OAuth 模块必须在其他含 :param 路由之前，避免参数化路由冲突
router.use(authRoutes);
router.use(oauthRoutes);
router.use(articleRoutes);
router.use(userRoutes);
router.use(contentRoutes);
router.use(mediaRoutes);
router.use(productRoutes);
router.use(memberRoutes);
router.use(systemRoutes);

export { router as apiRouter };
