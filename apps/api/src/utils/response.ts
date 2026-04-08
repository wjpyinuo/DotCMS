/**
 * 统一响应格式 helpers
 *
 * 规范：code 与 HTTP 状态码一致
 *   成功 → code: 200
 *   失败 → code: 4xx/5xx（由 AppError 生成）
 *   data → 业务数据
 *   message → 人类可读描述
 */

export function success<T = unknown>(data: T | null = null, message = '操作成功') {
  return { code: 200, message, data }
}

export function created<T = unknown>(data: T | null = null, message = '创建成功') {
  return { code: 201, message, data }
}

export function paginate<T = unknown>(list: T[], total: number, page = 1, pageSize = 10) {
  return {
    code: 200,
    message: '查询成功',
    data: {
      items: list,
      pagination: {
        total,
        page: Number(page),
        pageSize: Number(pageSize),
        totalPages: Math.ceil(total / Number(pageSize)),
      },
    },
  }
}

export function listResponse<T = unknown>(list: T[], message = '查询成功') {
  return { code: 200, message, data: list }
}

export function deleted(message = '删除成功') {
  return { code: 200, message }
}
