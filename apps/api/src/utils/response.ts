/**
 * 统一响应格式 helpers
 */
export function success<T = unknown>(data: T | null = null, message = '操作成功') {
  return { code: 0, message, data }
}

export function paginate<T = unknown>(list: T[], total: number, page = 1, pageSize = 10) {
  return {
    code: 0, message: '查询成功',
    data: { list, pagination: { total, page: Number(page), pageSize: Number(pageSize), totalPages: Math.ceil(total / Number(pageSize)) } },
  }
}

export function errorResponse(message = '操作失败', statusCode = 500) {
  return { code: statusCode, message }
}

export function listResponse<T = unknown>(list: T[], message = '查询成功') {
  return { code: 0, message, data: list }
}
