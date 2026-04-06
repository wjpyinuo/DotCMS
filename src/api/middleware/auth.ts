/**
 * 认证与授权中间件
 *
 * 职责：
 * 1. JWT Token 生成与验证
 * 2. 角色权限检查（带内存缓存，避免每次请求查 DB）
 * 3. 可选认证（公开接口但需要识别用户时）
 */
import jwt from 'jsonwebtoken';
import prisma from '../../database/prisma/client.js';
import { AppError } from '../../core/app-error.js';
import type { Request, Response, NextFunction, RequestHandler } from 'express';

// ---- 配置 ----
function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET 环境变量未设置');
  return secret;
}

const JWT_EXPIRES: string = process.env.JWT_EXPIRES || '7d';

// ---- 权限缓存 ----
interface CachedPermissions {
  permissions: string[];
  isSystem: boolean;
  expiresAt: number;
}

const permissionCache = new Map<string, CachedPermissions>();
const PERMISSION_CACHE_TTL = 5 * 60_1000; // 5 分钟

function getCachedPermissions(roleId: string): CachedPermissions | null {
  const cached = permissionCache.get(roleId);
  if (!cached) return null;
  if (Date.now() > cached.expiresAt) {
    permissionCache.delete(roleId);
    return null;
  }
  return cached;
}

function setCachedPermissions(roleId: string, perms: string[], isSystem: boolean): void {
  permissionCache.set(roleId, {
    permissions: perms,
    isSystem,
    expiresAt: Date.now() + PERMISSION_CACHE_TTL,
  });
  // 防止内存泄漏，最多缓存 1000 个角色
  if (permissionCache.size > 1000) {
    const now = Date.now();
    for (const [k, v] of permissionCache) {
      if (now > v.expiresAt) permissionCache.delete(k);
    }
    // 如果清理后仍然超标，强制淘汰最早写入的条目
    if (permissionCache.size > 1000) {
      const excess = permissionCache.size - 800; // 降到 800，留缓冲
      const keys = Array.from(permissionCache.keys());
      for (let i = 0; i < excess; i++) {
        permissionCache.delete(keys[i]);
      }
    }
  }
}

/** 手动清除权限缓存（角色更新时调用） */
export function invalidatePermissionCache(roleId?: string): void {
  if (roleId) {
    permissionCache.delete(roleId);
  } else {
    permissionCache.clear();
  }
}

/**
 * 清理过期的权限缓存（定时任务调用）
 */
export function cleanupPermissionCache(): number {
  const now = Date.now();
  let cleaned = 0;
  for (const [k, v] of permissionCache) {
    if (now > v.expiresAt) {
      permissionCache.delete(k);
      cleaned++;
    }
  }
  return cleaned;
}


// ---- 类型扩展 ----
export interface JwtPayload {
  id: string;
  username: string;
  roleId: string;
  iat?: number;
  exp?: number;
  iss?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

// ---- Token 生成 ----

/**
 * 生成访问 Token
 */
export function generateToken(user: { id: string; username: string; roleId: string }): string {
  return jwt.sign(
    { id: user.id, username: user.username, roleId: user.roleId },
    getJwtSecret(),
    { expiresIn: JWT_EXPIRES, issuer: 'qidot-cms' },
  );
}

/**
 * 生成刷新 Token（30天）
 */
export function generateRefreshToken(user: { id: string }): string {
  return jwt.sign(
    { id: user.id, type: 'refresh' },
    getJwtSecret(),
    { expiresIn: '30d', issuer: 'qidot-cms' },
  );
}

// ---- 中间件 ----

/**
 * 必须认证 — 拦截未登录请求
 */
export function authGuard(req: Request, _res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    throw AppError.unauthorized();
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret(), { issuer: 'qidot-cms' }) as JwtPayload;
    req.user = decoded;
    next();
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'TokenExpiredError') {
      throw AppError.unauthorized('登录已过期，请重新登录');
    }
    throw AppError.unauthorized('无效的登录凭证');
  }
}

/**
 * 可选认证 — 有 token 就解析，没有也放行
 */
export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (token) {
    try {
      req.user = jwt.verify(token, getJwtSecret(), { issuer: 'qidot-cms' }) as JwtPayload;
    } catch {
      // token 无效静默跳过
    }
  }
  next();
}

/**
 * 权限检查 — 要求用户拥有指定权限（带缓存）
 */
export function requirePermission(...permissions: string[]): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw AppError.unauthorized();

    // 先查缓存
    let perms: string[];
    let isSystem: boolean;
    const cached = getCachedPermissions(req.user.roleId);

    if (cached) {
      perms = cached.permissions;
      isSystem = cached.isSystem;
    } else {
      const role = await prisma.role.findUnique({
        where: { id: req.user.roleId },
      });
      if (!role) throw AppError.forbidden('角色不存在');

      isSystem = role.isSystem;
      perms = JSON.parse(role.permissions || '[]');
      setCachedPermissions(req.user.roleId, perms, isSystem);
    }

    // 系统角色（超级管理员）跳过检查
    if (isSystem) return next();

    const hasPermission = permissions.some((p) => perms.includes(p) || perms.includes('*'));
    if (!hasPermission) throw AppError.forbidden();
    next();
  };
}

// ---- 工具函数 ----

/**
 * 从请求中提取 Token
 * 优先级：Authorization header > Cookie
 */
function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    return header.slice(7);
  }
  return req.cookies?.token || null;
}
