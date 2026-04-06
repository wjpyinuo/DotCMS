/**
 * 认证路由 — 登录/注册/短信
 * 路径相对于 /api
 */
import { Router } from 'express';
import { strictRateLimiter } from '../../../middleware/security.js';
import { validate, userRules } from '../../middleware/validate.js';
import * as user from '../../controllers/user.controller.js';
import * as oauth from '../../controllers/oauth.controller.js';

const router = Router();

// 认证
router.post('/auth/login', strictRateLimiter, userRules.login, validate, user.login);
router.post('/auth/register', strictRateLimiter, userRules.create, validate, user.register);
router.post('/auth/phone-register', strictRateLimiter, oauth.phoneRegister);
router.post('/auth/phone-login', strictRateLimiter, oauth.phoneLogin);

// 短信
router.post('/sms/send', strictRateLimiter, oauth.sendCode);
router.post('/sms/verify', oauth.checkCode);

// OAuth 路由在 oauth.ts 模块中统一管理

export default router;
