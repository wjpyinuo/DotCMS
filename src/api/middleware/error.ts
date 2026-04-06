/**
 * 全局错误处理中间件
 * 统一捕获所有异常，返回标准格式
 */
import { AppError } from '../../core/app-error.js';
import { logger } from '../../utils/logger.js';
import type { Request, Response, NextFunction } from 'express';

export function errorHandler(err: Error & { code?: string; statusCode?: number; meta?: Record<string, unknown>; type?: string; details?: unknown }, req: Request, res: Response, _next: NextFunction): void {
  // AppError：业务预期错误
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      code: err.statusCode,
      message: err.message,
      ...(err.details && { details: err.details }),
    });
    return;
  }

  // Prisma 已知错误
  if (err.code === 'P2002') {
    const fields = (err.meta as { target?: string[] })?.target?.join(', ') || '';
    res.status(409).json({ code: 409, message: `数据冲突：${fields} 已存在` });
    return;
  }

  if (err.code === 'P2025') {
    res.status(404).json({ code: 404, message: '操作的记录不存在' });
    return;
  }

  // Multer 文件上传错误
  if (err.code === 'LIMIT_FILE_SIZE') {
    res.status(400).json({ code: 400, message: '文件大小超出限制' });
    return;
  }

  if (err.code === 'LIMIT_FILE_COUNT') {
    res.status(400).json({ code: 400, message: '文件数量超出限制' });
    return;
  }

  // JSON 解析错误
  if (err.type === 'entity.parse.failed') {
    res.status(400).json({ code: 400, message: '请求体 JSON 格式错误' });
    return;
  }

  // 未知错误 — 记录日志，返回通用消息
  const statusCode = err.statusCode || 500;
  logger.error(`[${req.method}] ${req.originalUrl} - ${err.message}`, {
    stack: err.stack,
    body: req.body,
    user: req.user?.id,
  });

  res.status(statusCode).json({
    code: statusCode,
    message: process.env.NODE_ENV === 'production' ? '服务器内部错误' : err.message,
  });
}
