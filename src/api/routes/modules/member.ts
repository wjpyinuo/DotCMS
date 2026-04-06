/**
 * 会员中心路由
 * 路径相对于 /api
 */
import { Router } from 'express';
import { authGuard, optionalAuth } from '../../middleware/auth.js';
import * as member from '../../controllers/member.controller.js';
import * as favorite from '../../controllers/favorite.controller.js';
import * as user from '../../controllers/user.controller.js';

const router = Router();

// 用户信息
router.get('/auth/me', authGuard, user.me);
router.put('/auth/me', authGuard, user.updateMe);
router.post('/auth/password', authGuard, user.changePassword);

// 收藏
router.post('/favorites/toggle', authGuard, favorite.toggle);
router.get('/favorites/my', authGuard, favorite.myFavorites);
router.get('/favorites/check/:articleId', optionalAuth, favorite.check);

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

export default router;
