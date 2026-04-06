/**
 * 用户控制器
 *
 * 职责：登录、注册、用户 CRUD、密码管理
 */
import bcrypt from 'bcryptjs';
import prisma from '../../database/prisma/client.js';
import { generateToken, generateRefreshToken } from '../middleware/auth.js';
import { success, paginate } from '../../utils/response.js';
import { AppError } from '../../core/app-error.js';
import { getConfig } from '../../core/config.js';
import { logger } from '../../utils/logger.js';

// ---- 密码策略 ----
const PASSWORD_MIN_LENGTH = 8;
function validatePassword(pw) {
  if (!pw || pw.length < PASSWORD_MIN_LENGTH) {
    throw AppError.badRequest(`密码至少 ${PASSWORD_MIN_LENGTH} 位`);
  }
  if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(pw)) {
    throw AppError.badRequest('密码必须包含大小写字母和数字');
  }
}

/**
 * 登录
 */
export async function login(req, res, next) {
  try {
    const { username, password } = req.body;

    const user = await prisma.user.findFirst({
      where: { OR: [{ username }, { email: username }] },
      include: { role: true },
    });

    if (!user) throw AppError.unauthorized('用户名或密码错误');
    if (user.status === 0) throw AppError.forbidden('账号已被禁用');

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) throw AppError.unauthorized('用户名或密码错误');

    // 更新登录信息
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(), lastLoginIp: req.ip },
    });

    const token = generateToken(user);
    const refreshToken = generateRefreshToken(user);

    // 记录日志（异步，不阻塞响应）
    prisma.operationLog.create({
      data: { userId: user.id, action: 'login', module: 'auth', detail: '用户登录', ip: req.ip },
    }).catch(() => {});

    res.json(success({
      token,
      refreshToken,
      user: {
        id: user.id,
        username: user.username,
        nickname: user.nickname,
        email: user.email,
        avatar: user.avatar,
        role: user.role?.name,
      },
    }, '登录成功'));
  } catch (err) { next(err); }
}

/**
 * 注册
 */
export async function register(req, res, next) {
  try {
    const { username, email, password, nickname, phone } = req.body;

    // 检查是否允许注册
    const enableReg = await getConfig('member.enable_register', '1');
    if (enableReg !== '1') throw AppError.forbidden('注册功能已关闭');

    // 密码校验
    validatePassword(password);

    // 检查重名
    const exists = await prisma.user.findFirst({
      where: { OR: [{ username }, ...(email ? [{ email }] : [])] },
    });
    if (exists) throw AppError.conflict('用户名或邮箱已存在');

    // 获取默认角色
    let role = await prisma.role.findFirst({ where: { name: '普通会员' } });
    if (!role) {
      role = await prisma.role.create({
        data: { name: '普通会员', permissions: '[]' },
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: {
        username,
        email: email || '',
        password: hashedPassword,
        nickname: nickname || username,
        phone: phone || '',
        status: 1,
        roleId: role.id,
      },
    });

    const token = generateToken(user);

    res.status(201).json(success({
      token,
      user: { id: user.id, username: user.username, nickname: user.nickname, email: user.email },
    }, '注册成功'));
  } catch (err) { next(err); }
}

/**
 * 获取当前用户信息
 */
export async function me(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: { role: true },
    });
    if (!user) throw AppError.notFound('用户');

    res.json(success({
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      email: user.email,
      avatar: user.avatar,
      phone: user.phone,
      role: user.role?.name,
      level: user.level,
      points: user.points,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
    }));
  } catch (err) { next(err); }
}

/**
 * 更新当前用户信息
 */
export async function updateMe(req, res, next) {
  try {
    const { nickname, avatar, phone, email } = req.body;
    const data = {};
    if (nickname !== undefined) data.nickname = nickname;
    if (avatar !== undefined) data.avatar = avatar;
    if (phone !== undefined) data.phone = phone;
    if (email !== undefined) {
      // 检查邮箱唯一性
      const existing = await prisma.user.findFirst({
        where: { email, id: { not: req.user.id } },
      });
      if (existing) throw AppError.conflict('该邮箱已被使用');
      data.email = email;
    }

    const user = await prisma.user.update({ where: { id: req.user.id }, data });

    res.json(success({
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      email: user.email,
      avatar: user.avatar,
      phone: user.phone,
    }, '更新成功'));
  } catch (err) { next(err); }
}

/**
 * 修改密码
 */
export async function changePassword(req, res, next) {
  try {
    const { oldPassword, newPassword } = req.body;

    validatePassword(newPassword);

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) throw AppError.notFound('用户');

    const valid = await bcrypt.compare(oldPassword, user.password);
    if (!valid) throw AppError.badRequest('原密码错误');

    const hashed = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: { password: hashed },
    });

    res.json(success(null, '密码修改成功'));
  } catch (err) { next(err); }
}

/**
 * 用户列表（管理员）
 */
export async function list(req, res, next) {
  try {
    const { page = 1, pageSize = 20, keyword, status, roleId } = req.query;
    const where = {};

    if (keyword) {
      where.OR = [
        { username: { contains: keyword } },
        { email: { contains: keyword } },
        { nickname: { contains: keyword } },
      ];
    }
    if (status !== undefined) where.status = Number(status);
    if (roleId) where.roleId = roleId;

    const [list, total] = await Promise.all([
      prisma.user.findMany({
        where,
        include: { role: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.user.count({ where }),
    ]);

    res.json(paginate(list.map(u => ({ ...u, password: undefined })), total, page, pageSize));
  } catch (err) { next(err); }
}

/**
 * 创建用户（管理员）
 */
export async function create(req, res, next) {
  try {
    const { username, email, password, nickname, phone, roleId, status = 1 } = req.body;

    validatePassword(password);

    const exists = await prisma.user.findFirst({
      where: { OR: [{ username }, ...(email ? [{ email }] : [])] },
    });
    if (exists) throw AppError.conflict('用户名或邮箱已存在');

    const hashedPassword = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: {
        username,
        email: email || '',
        password: hashedPassword,
        nickname: nickname || username,
        phone: phone || '',
        status: Number(status),
        roleId,
      },
    });

    res.status(201).json(success({ ...user, password: undefined }, '创建成功'));
  } catch (err) { next(err); }
}

/**
 * 更新用户（管理员）
 */
export async function update(req, res, next) {
  try {
    const { id } = req.params;
    const { nickname, email, phone, roleId, status, password } = req.body;

    const data = {};
    if (nickname !== undefined) data.nickname = nickname;
    if (email !== undefined) data.email = email;
    if (phone !== undefined) data.phone = phone;
    if (roleId !== undefined) data.roleId = roleId;
    if (status !== undefined) data.status = Number(status);
    if (password) {
      validatePassword(password);
      data.password = await bcrypt.hash(password, 12);
    }

    const user = await prisma.user.update({ where: { id }, data });
    res.json(success({ ...user, password: undefined }, '更新成功'));
  } catch (err) { next(err); }
}

/**
 * 删除用户（管理员）
 */
export async function remove(req, res, next) {
  try {
    const { id } = req.params;

    if (id === req.user.id) throw AppError.badRequest('不能删除自己');

    // 事务：清理用户关联数据后删除用户
    await prisma.$transaction([
      prisma.favorite.deleteMany({ where: { userId: id } }),
      prisma.pointsLog.deleteMany({ where: { userId: id } }),
      prisma.message.deleteMany({ where: { userId: id } }),
      prisma.operationLog.deleteMany({ where: { userId: id } }),
      prisma.lotteryDraw.deleteMany({ where: { userId: id } }),
      prisma.lotteryRecord.deleteMany({ where: { userId: id } }),
      prisma.comment.updateMany({ where: { userId: id }, data: { userId: null } }),
      prisma.inquiry.updateMany({ where: { userId: id }, data: { userId: null } }),
      prisma.article.updateMany({ where: { authorId: id }, data: { authorId: req.user.id } }),
      prisma.user.delete({ where: { id } }),
    ]);

    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}
