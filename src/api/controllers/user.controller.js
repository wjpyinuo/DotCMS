// 用户控制器
import bcrypt from 'bcryptjs';
import prisma from '../../database/prisma/client.js';
import { generateToken, generateRefreshToken } from '../middleware/auth.js';
import { success, paginate } from '../../utils/response.js';
import { logger } from '../../utils/logger.js';


/**
 * 登录
 */
export async function login(req, res, next) {
  try {
    const { username, password } = req.body;

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { username },
          { email: username },
        ],
      },
      include: { role: true },
    });

    if (!user) {
      return res.status(401).json({ code: 401, message: '用户名或密码错误' });
    }

    if (user.status === 0) {
      return res.status(403).json({ code: 403, message: '账号已被禁用' });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ code: 401, message: '用户名或密码错误' });
    }

    // 更新登录信息
    await prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        lastLoginIp: req.ip,
      },
    });

    const token = generateToken(user);
    const refreshToken = generateRefreshToken(user);

    // 记录日志
    await prisma.operationLog.create({
      data: {
        userId: user.id,
        action: 'login',
        module: 'auth',
        detail: '用户登录',
        ip: req.ip,
      },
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
  } catch (err) {
    next(err);
  }
}

/**
 * 注册（前台）
 */
export async function register(req, res, next) {
  try {
    const { username, email, password, nickname, phone } = req.body;

    // 检查是否允许注册
    const { getConfig } = await import('../../core/config.js');
    const enableReg = await getConfig('member.enable_register', '1');
    if (enableReg !== '1') {
      return res.status(403).json({ code: 403, message: '注册功能已关闭' });
    }

    // 检查重名
    const exists = await prisma.user.findFirst({
      where: { OR: [{ username }, { email }] },
    });
    if (exists) {
      return res.status(400).json({ code: 400, message: '用户名或邮箱已存在' });
    }

    // 获取默认角色
    const defaultRoleName = await getConfig('member.default_role', 'member');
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
        email,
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
      user: {
        id: user.id,
        username: user.username,
        nickname: user.nickname,
        email: user.email,
      },
    }, '注册成功'));
  } catch (err) {
    next(err);
  }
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

    if (!user) {
      return res.status(404).json({ code: 404, message: '用户不存在' });
    }

    res.json(success({
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      email: user.email,
      avatar: user.avatar,
      phone: user.phone,
      role: user.role?.name,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
    }));
  } catch (err) {
    next(err);
  }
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
    if (email !== undefined) data.email = email;

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data,
    });

    res.json(success({
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      email: user.email,
      avatar: user.avatar,
      phone: user.phone,
    }, '更新成功'));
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
    if (!/[a-zA-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      return res.status(400).json({ code: 400, message: '密码需包含字母和数字' });
    }

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) {
      return res.status(404).json({ code: 404, message: '用户不存在' });
    }

    const valid = await bcrypt.compare(oldPassword, user.password);
    if (!valid) {
      return res.status(400).json({ code: 400, message: '原密码错误' });
    }

    const hashed = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: { password: hashed },
    });

    res.json(success(null, '密码修改成功'));
  } catch (err) {
    next(err);
  }
}

/**
 * 获取用户列表（管理员）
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

    res.json(paginate(list.map(u => ({
      ...u,
      password: undefined,
    })), total, page, pageSize));
  } catch (err) {
    next(err);
  }
}

/**
 * 创建用户（管理员）
 */
export async function create(req, res, next) {
  try {
    const { username, email, password, nickname, phone, roleId, status = 1 } = req.body;

    if (!password || password.length < 6) {
      return res.status(400).json({ code: 400, message: '密码至少6位，不能为空' });
    }

    const exists = await prisma.user.findFirst({
      where: { OR: [{ username }, { email }] },
    });
    if (exists) {
      return res.status(400).json({ code: 400, message: '用户名或邮箱已存在' });
    }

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
  } catch (err) {
    next(err);
  }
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
    if (password) data.password = await bcrypt.hash(password, 12);

    const user = await prisma.user.update({ where: { id }, data });

    res.json(success({ ...user, password: undefined }, '更新成功'));
  } catch (err) {
    next(err);
  }
}

/**
 * 删除用户（管理员）
 */
export async function remove(req, res, next) {
  try {
    const { id } = req.params;

    // 不能删除自己
    if (id === req.user.id) {
      return res.status(400).json({ code: 400, message: '不能删除自己' });
    }

    await prisma.user.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) {
    next(err);
  }
}
