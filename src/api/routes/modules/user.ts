/**
 * 用户管理 & 角色管理路由
 * 路径相对于 /api
 */
import { Router } from 'express';
import { authGuard, requirePermission } from '../../middleware/auth.js';
import { validate, userRules, paginationRules } from '../../middleware/validate.js';
import * as user from '../../controllers/user.controller.js';
import * as role from '../../controllers/role.controller.js';

const router = Router();

// 用户管理
router.get('/users', authGuard, paginationRules, validate, user.list);
router.post('/users', authGuard, requirePermission('user:create'), user.create);
router.put('/users/:id', authGuard, requirePermission('user:update'), user.update);
router.delete('/users/:id', authGuard, requirePermission('user:delete'), user.remove);

// 角色管理
router.get('/roles', authGuard, role.list);
router.post('/roles', authGuard, requirePermission('role:create'), role.create);
router.put('/roles/:id', authGuard, requirePermission('role:update'), role.update);
router.delete('/roles/:id', authGuard, requirePermission('role:delete'), role.remove);

export default router;
