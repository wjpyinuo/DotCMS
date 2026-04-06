/**
 * OAuth 路由 — 统一管理所有 OAuth 相关端点
 * 路径相对于 /api
 *
 * 注意：参数化路由 /oauth/:provider/* 必须在 /oauth/accounts 等具体路径之后
 */
import { Router } from 'express';
import { authGuard } from '../../middleware/auth.js';
import * as oauth from '../../controllers/oauth.controller.js';

const router = Router();

// 公开端点
router.get('/oauth/providers', oauth.oauthProviders);

// 用户自己的 OAuth 账号（必须在 :provider 之前)
router.get('/oauth/accounts', authGuard, oauth.myAccounts);
router.delete('/oauth/:provider/unbind', authGuard, oauth.unbindSocial);

// 参数化路由（必须在具体路径之后)
router.get('/oauth/:provider/url', oauth.oauthUrl);
router.get('/oauth/:provider/callback', oauth.oauthCallback);

export default router;
