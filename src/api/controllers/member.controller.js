// 会员中心控制器
import prisma from '../../database/prisma/client.js';
import bcrypt from 'bcryptjs';
import { success, paginate } from '../../utils/response.js';
import {
  dailyCheckin, getUserLevel, getLevels, getPointsStats,
  addPoints, sendMessage,
} from '../../services/member.service.js';


/**
 * 会员中心仪表盘
 */
export async function dashboard(req, res, next) {
  try {
    const userId = req.user.id;
    const [level, user, favCount, inquiryCount, unreadMsg] = await Promise.all([
      getUserLevel(userId),
      prisma.user.findUnique({
        where: { id: userId },
        select: { createdAt: true, lastLoginAt: true },
      }),
      prisma.favorite.count({ where: { userId } }),
      prisma.inquiry.count({ where: { userId } }),
      prisma.message.count({ where: { userId, isRead: false } }),
    ]);

    res.json(success({
      level,
      stats: {
        favorites: favCount,
        inquiries: inquiryCount,
        unreadMessages: unreadMsg,
        registeredAt: user.createdAt,
        lastLoginAt: user.lastLoginAt,
      },
    }));
  } catch (err) {
    next(err);
  }
}

/**
 * 个人资料
 */
export async function getProfile(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true, username: true, nickname: true, email: true,
        avatar: true, phone: true, company: true, address: true,
        level: true, points: true, createdAt: true, lastLoginAt: true,
        role: { select: { name: true } },
      },
    });

    res.json(success(user));
  } catch (err) {
    next(err);
  }
}

/**
 * 更新个人资料
 */
export async function updateProfile(req, res, next) {
  try {
    const { nickname, avatar, phone, company, address } = req.body;
    const data = {};
    if (nickname !== undefined) data.nickname = nickname;
    if (avatar !== undefined) data.avatar = avatar;
    if (phone !== undefined) data.phone = phone;
    if (company !== undefined) data.company = company;
    if (address !== undefined) data.address = address;

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data,
      select: {
        id: true, username: true, nickname: true, email: true,
        avatar: true, phone: true, company: true, address: true,
      },
    });

    res.json(success(user, '资料更新成功'));
  } catch (err) {
    next(err);
  }
}

/**
 * 修改密码
 */
export async function changePassword(req, res, next) {
  try {
    const { oldPassword, newPassword } = req.body;

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ code: 400, message: '新密码至少6位' });
    }

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const valid = await bcrypt.compare(oldPassword, user.password);
    if (!valid) {
      return res.status(400).json({ code: 400, message: '原密码错误' });
    }

    await prisma.user.update({
      where: { id: req.user.id },
      data: { password: await bcrypt.hash(newPassword, 12) },
    });

    res.json(success(null, '密码修改成功'));
  } catch (err) {
    next(err);
  }
}

/**
 * 我的收藏
 */
export async function myFavorites(req, res, next) {
  try {
    const { page = 1, pageSize = 12 } = req.query;
    const userId = req.user.id;

    const [list, total] = await Promise.all([
      prisma.favorite.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
        include: {
          article: {
            select: {
              id: true, title: true, slug: true, cover: true,
              excerpt: true, price: true, createdAt: true,
              category: { select: { name: true, slug: true } },
            },
          },
        },
      }),
      prisma.favorite.count({ where: { userId } }),
    ]);

    res.json(paginate(list, total, page, pageSize));
  } catch (err) {
    next(err);
  }
}

/**
 * 我的询价
 */
export async function myInquiries(req, res, next) {
  try {
    const { page = 1, pageSize = 10 } = req.query;
    const userId = req.user.id;

    const where = { userId };

    const [list, total] = await Promise.all([
      prisma.inquiry.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.inquiry.count({ where }),
    ]);

    res.json(paginate(list, total, page, pageSize));
  } catch (err) {
    next(err);
  }
}

/**
 * 积分记录
 */
export async function pointsHistory(req, res, next) {
  try {
    const { page = 1, pageSize = 20, type } = req.query;
    const userId = req.user.id;
    const where = { userId };
    if (type) where.type = type;

    const [list, total, stats] = await Promise.all([
      prisma.pointsLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.pointsLog.count({ where }),
      getPointsStats(userId),
    ]);

    res.json({
      ...paginate(list, total, page, pageSize),
      stats: { earned: stats.earned, spent: stats.spent },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 签到
 */
export async function checkin(req, res, next) {
  try {
    const result = await dailyCheckin(req.user.id);
    res.json(success(result, result.message));
  } catch (err) {
    next(err);
  }
}

/**
 * 等级列表
 */
export async function levels(req, res, next) {
  try {
    const levelInfo = await getUserLevel(req.user.id);
    res.json(success({
      levels: getLevels(),
      current: levelInfo,
    }));
  } catch (err) {
    next(err);
  }
}

/**
 * 我的消息
 */
export async function myMessages(req, res, next) {
  try {
    const { page = 1, pageSize = 20, unread } = req.query;
    const userId = req.user.id;
    const where = { userId };
    if (unread === '1') where.isRead = false;

    const [list, total, unreadCount] = await Promise.all([
      prisma.message.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.message.count({ where }),
      prisma.message.count({ where: { userId, isRead: false } }),
    ]);

    res.json({
      ...paginate(list, total, page, pageSize),
      unreadCount,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 标记消息已读
 */
export async function markMessageRead(req, res, next) {
  try {
    const { id } = req.params;
    await prisma.message.updateMany({
      where: { id, userId: req.user.id },
      data: { isRead: true },
    });
    res.json(success(null, '已读'));
  } catch (err) {
    next(err);
  }
}

/**
 * 全部已读
 */
export async function markAllRead(req, res, next) {
  try {
    await prisma.message.updateMany({
      where: { userId: req.user.id, isRead: false },
      data: { isRead: true },
    });
    res.json(success(null, '全部已读'));
  } catch (err) {
    next(err);
  }
}

/**
 * 获取未读消息数
 */
export async function unreadCount(req, res, next) {
  try {
    const count = await prisma.message.count({
      where: { userId: req.user.id, isRead: false },
    });
    res.json(success({ count }));
  } catch (err) {
    next(err);
  }
}
