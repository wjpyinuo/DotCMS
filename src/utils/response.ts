/**
 * 统一响应格式
 * 所有 API 返回 { code, message, data } 结构
 */

interface SuccessResponse<T> {
  code: number;
  message: string;
  data: T | null;
}

interface Pagination {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface PaginateResponse<T> {
  code: number;
  message: string;
  data: {
    list: T[];
    pagination: Pagination;
  };
}

/**
 * 成功响应
 */
export function success<T = unknown>(data: T | null = null, message: string = '操作成功'): SuccessResponse<T> {
  return { code: 0, message, data };
}

/**
 * 分页响应
 */
export function paginate<T = unknown>(list: T[], total: number, page: number = 1, pageSize: number = 10): PaginateResponse<T> {
  return {
    code: 0,
    message: '查询成功',
    data: {
      list,
      pagination: {
        total: Number(total),
        page: Number(page),
        pageSize: Number(pageSize),
        totalPages: Math.ceil(total / pageSize),
      },
    },
  };
}

/**
 * 错误响应（不抛异常时使用）
 */
export function errorResponse(message: string = '操作失败', _code: string = 'ERROR', statusCode: number = 500, details: unknown = null) {
  return {
    code: statusCode,
    message,
    ...(details !== null && { details }),
  };
}

/**
 * 列表响应（无分页）
 */
export function listResponse<T = unknown>(list: T[], message: string = '查询成功') {
  return { code: 0, message, data: list };
}
