// 操作日志中间件
import prisma from '../../database/prisma/client.js';
import { paginate } from '../../utils/response.js';
import type { Request, Response, NextFunction, RequestHandler } from 'express';

/**
 * 记录操作日志
 */
export function logOperation(module: string, action: string, detail: string | ((req: Request) => string) = ''): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    const originalJson = res.json.bind(res);

    res.json = function (body: unknown) {
      // 异步记录日志（不影响响应速度）
      if (req.user) {
        prisma.operationLog
          .create({
            data: {
              userId: req.user.id,
              action,
              module,
              detail: typeof detail === 'function' ? detail(req) : detail,
              ip: req.ip || req.socket?.remoteAddress || '',
            },
          })
          .catch(() => {});
      }

      return originalJson(body);
    } as Response['json'];

    next();
  };
}

/**
 * 查询操作日志
 */
export async function getLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { page = 1, pageSize = 20, module, userId } = req.query;
    const where: Record<string, unknown> = {};
    if (module) where.module = module;
    if (userId) where.userId = userId;

    const [list, total] = await Promise.all([
      prisma.operationLog.findMany({
        where,
        include: { user: { select: { id: true, username: true, nickname: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.operationLog.count({ where }),
    ]);

    res.json(paginate(list, total, Number(page), Number(pageSize)));
  } catch (err) {
    next(err);
  }
}
