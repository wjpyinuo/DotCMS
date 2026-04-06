/**
 * 认证与授权中间件
 *
 * 职责：
 * 1. JWT Token 生成与验证
 * 2. 角色权限检查
 * 3. 可选认证（公开接口但需要识别用户时）
 */
import jwt from 'jsonwebtoken';
import prisma from '../../database/prisma/client.js';
import { AppError } from '../../core/app-error.js';

// ---- 配置 ----
function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET 环境变量未设置');
  return secret;
}

const JWT_EXPIRES = process.env.JWT_EXPIRES || '7d';

// ---- Token 生成 ----

/**
 * 生成访问 Token
 */
export function generateToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, roleId: user.roleId },
    getJwtSecret(),
    { expiresIn: JWT_EXPIRES, issuer: 'qidot-cms' }
  );
}

/**
 * 生成刷新 Token（30天）
 */
export function generateRefreshToken(user) {
  return jwt.sign(
    { id: user.id, type: 'refresh' },
    getJwtSecret(),
    { expiresIn: '30d', issuer: 'qidot-cms' }
  );
}

// ---- 中间件 ----

/**
 * 必须认证 — 拦截未登录请求
 */
export function authGuard(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    throw AppError.unauthorized();
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret(), { issuer: 'qidot-cms' });
    req.user = decoded;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw AppError.unauthorized('登录已过期，请重新登录');
    }
    throw AppError.unauthorized('无效的登录凭证');
  }
}

/**
 * 可选认证 — 有 token 就解析，没有也放行
 */
export function optionalAuth(req, res, next) {
  const token = extractToken(req);
  if (token) {
    try {
      req.user = jwt.verify(token, getJwtSecret(), { issuer: 'qidot-cms' });
    } catch {
      // token 无效静默跳过
    }
  }
  next();
}

/**
 * 权限检查 — 要求用户拥有指定权限
 * @param  {...string} permissions 需要的权限列表（任一匹配即通过）
 */
export function requirePermission(...permissions) {
  return async (req, res, next) => {
    if (!req.user) throw AppError.unauthorized();

    const role = await prisma.role.findUnique({
      where: { id: req.user.roleId },
    });

    if (!role) throw AppError.forbidden('角色不存在');

    // 系统角色（超级管理员）跳过检查
    if (role.isSystem) return next();

    const userPerms = JSON.parse(role.permissions || '[]');
    const hasPermission = permissions.some(
      p => userPerms.includes(p) || userPerms.includes('*')
    );

    if (!hasPermission) throw AppError.forbidden();
    next();
  };
}

// ---- 工具函数 ----

/**
 * 从请求中提取 Token
 * 优先级：Authorization header > Cookie
 */
function extractToken(req) {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    return header.slice(7);
  }
  return req.cookies?.token || null;
}
