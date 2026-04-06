// 错误处理中间件
import { logger } from '../../utils/logger.js';

export function errorHandler(err, req, res, _next) {
  logger.error(`${req.method} ${req.url} - ${err.message}`, { stack: err.stack });

  // Prisma 错误
  if (err.code === 'P2002') {
    return res.status(400).json({
      code: 400,
      message: '数据已存在（唯一约束冲突）',
    });
  }
  if (err.code === 'P2025') {
    return res.status(404).json({
      code: 404,
      message: '记录不存在',
    });
  }
  if (err.code === 'P2003') {
    return res.status(400).json({
      code: 400,
      message: '关联数据不存在（外键约束）',
    });
  }
  if (err.code === 'P2014') {
    return res.status(400).json({
      code: 400,
      message: '数据关系冲突',
    });
  }
  if (err.code && err.code.startsWith('P')) {
    return res.status(400).json({
      code: 400,
      message: '数据库操作失败',
    });
  }

  // 验证错误
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      code: 400,
      message: err.message,
    });
  }

  // JSON 解析错误
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      code: 400,
      message: '请求数据格式错误',
    });
  }

  // 文件太大
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      code: 400,
      message: '上传文件超出大小限制',
    });
  }

  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    code: status,
    message: process.env.NODE_ENV === 'production' ? '服务器内部错误' : err.message,
  });
}
