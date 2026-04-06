/**
 * Qidot CMS — 统一响应格式
 * 
 * 所有 API 接口使用统一的响应格式，便于前端解析
 */

import type { Response } from 'express';
import type { PaginatedResult } from '../types/index';

/**
 * 成功响应
 */
export function success<T>(res: Response, data: T, message = 'success', code = 200): void {
  res.status(code).json({ code, message, data });
}

/**
 * 分页响应
 */
export function paginate<T>(
  res: Response,
  items: T[],
  total: number,
  page: number,
  pageSize: number,
  message = 'success',
): void {
  const totalPages = Math.ceil(total / pageSize);
  const result: PaginatedResult<T> = { items, total, page, pageSize, totalPages };
  res.json({ code: 200, message, data: result });
}

/**
 * 列表响应（无分页）
 */
export function list<T>(res: Response, items: T[], message = 'success'): void {
  res.json({ code: 200, message, data: items });
}

/**
 * 创建成功
 */
export function created<T>(res: Response, data: T, message = '创建成功'): void {
  res.status(201).json({ code: 201, message, data });
}

/**
 * 无内容响应
 */
export function noContent(res: Response): void {
  res.status(204).end();
}

/**
 * 错误响应（通常由全局错误处理器处理，此方法为辅助）
 */
export function error(res: Response, statusCode: number, message: string, data: unknown = null): void {
  res.status(statusCode).json({ code: statusCode, message, data });
}

/**
 * 兼容旧代码的 response 对象
 */
export const response = { success, paginate, list, created, noContent, error };
