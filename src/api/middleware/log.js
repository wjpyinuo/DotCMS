// 操作日志中间件
import prisma from '../../database/prisma/client.js';
import { paginate } from '../../utils/response.js';

/**
 * 记录操作日志
 * @param {string} module - 模块名
 * @param {string} action - 操作类型
 * @param {string} detail - 详情
 */
export function logOperation(module, action, detail = '') {
  return async (req, res, next) => {
    const originalJson = res.json.bind(res);

    res.json = function (body) {
      // 异步记录日志（不影响响应速度）
      if (req.user) {
        prisma.operationLog.create({
          data: {
            userId: req.user.id,
            action,
            module,
            detail: typeof detail === 'function' ? detail(req) : detail,
            ip: req.ip || req.connection?.remoteAddress || '',
          },
        }).catch(() => {});
      }

      return originalJson(body);
    };

    next();
  };
}

/**
 * 查询操作日志
 */
export async function getLogs(req, res, next) {
  try {
    const { page = 1, pageSize = 20, module, userId } = req.query;
    const where = {};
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

    res.json(paginate(list, total, page, pageSize));
  } catch (err) { next(err); }
}
