// 统一响应格式

/**
 * 成功响应
 */
export function success(data = null, message = '操作成功') {
  return { code: 0, message, data };
}

/**
 * 分页响应
 */
export function paginate(list, total, page = 1, pageSize = 20) {
  return {
    code: 0,
    message: '查询成功',
    data: {
      list,
      pagination: {
        page: Number(page),
        pageSize: Number(pageSize),
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    },
  };
}

/**
 * 失败响应
 */
export function fail(message = '操作失败', code = 400) {
  return { code, message, data: null };
}
