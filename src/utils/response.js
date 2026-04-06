/**
 * 统一响应格式
 * 所有 API 返回 { code, message, data } 结构
 */

/**
 * 成功响应
 */
/**
 * 成功响应
 * @param {any} data - 响应数据
 * @param {string} message - 提示消息
 */
export function success(data = null, message = '操作成功') {
  return { code: 0, message, data };
}

/**
 * 分页响应
 */
export function paginate(list, total, page, pageSize) {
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
export function errorResponse(message, code = 'ERROR', statusCode = 500, details = null) {
  return {
    code: statusCode,
    message,
    ...(details && { details }),
  };
}

/**
 * 列表响应（无分页）
 */
export function listResponse(list, message = '查询成功') {
  return { code: 0, message, data: list };
}
