// JWT 认证中间件
import jwt from 'jsonwebtoken';
import prisma from '../../database/prisma/client.js';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('环境变量 JWT_SECRET 未设置，服务拒绝启动');
  }
  return secret;
}

const JWT_EXPIRES = process.env.JWT_EXPIRES || '7d';

/**
 * 生成 JWT Token
 */
export function generateToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, roleId: user.roleId },
    getJwtSecret(),
    { expiresIn: JWT_EXPIRES }
  );
}

/**
 * 生成 Refresh Token
 */
export function generateRefreshToken(user) {
  return jwt.sign(
    { id: user.id, type: 'refresh' },
    getJwtSecret(),
    { expiresIn: '30d' }
  );
}

/**
 * 验证 Token 中间件
 */
export function authGuard(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '') ||
                req.cookies?.token;

  if (!token) {
    return res.status(401).json({ code: 401, message: '请先登录' });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    req.user = decoded;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ code: 401, message: '登录已过期，请重新登录' });
    }
    return res.status(401).json({ code: 401, message: '无效的登录凭证' });
  }
}

/**
 * 可选认证（登录与否都放行）
 */
export function optionalAuth(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '') ||
                req.cookies?.token;

  if (token) {
    try {
      req.user = jwt.verify(token, getJwtSecret());
    } catch { /* 忽略无效 token */ }
  }
  next();
}

/**
 * 权限检查中间件
 */
export function requirePermission(...permissions) {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ code: 401, message: '请先登录' });
    }

    // 超级管理员（第一个用户）跳过检查
    const role = await prisma.role.findUnique({
      where: { id: req.user.roleId },
    });

    if (!role) {
      return res.status(403).json({ code: 403, message: '角色不存在' });
    }

    if (role.isSystem) return next(); // 系统角色拥有全部权限

    const userPerms = JSON.parse(role.permissions || '[]');
    const hasPermission = permissions.some(p => userPerms.includes(p) || userPerms.includes('*'));

    if (!hasPermission) {
      return res.status(403).json({ code: 403, message: '权限不足' });
    }

    next();
  };
}
