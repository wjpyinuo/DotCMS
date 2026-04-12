/**
 * 统一响应格式 helpers
 *
 * 规范：code 与 HTTP 状态码一致
 *   成功 → code: 200
 *   失败 → code: 4xx/5xx（由 AppError 生成）
 *   data → 业务数据
 *   message → 人类可读描述
 */

/**
 * 成功响应（200 OK）
 * @template T 业务数据类型
 * @param data - 响应数据，默认 null
 * @param message - 人类可读描述，默认 "操作成功"
 * @returns 标准成功响应对象
 */
export function success<T = unknown>(data: T | null = null, message = '操作成功') {
  return { code: 200, message, data }
}

/**
 * 创建成功响应（201 Created）
 * @template T 业务数据类型
 * @param data - 新创建的资源
 * @param message - 人类可读描述，默认 "创建成功"
 * @returns 标准创建响应对象
 */
export function created<T = unknown>(data: T | null = null, message = '创建成功') {
  return { code: 201, message, data }
}

/**
 * 分页响应（200 OK）
 * @template T 列表项类型
 * @param list - 当前页数据列表
 * @param total - 总记录数
 * @param page - 当前页码（1-based），默认 1
 * @param pageSize - 每页条数，默认 10
 * @returns 包含 items 和 pagination 的标准分页响应
 */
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

/**
 * 列表响应（无分页，200 OK）
 * @template T 列表项类型
 * @param list - 数据列表
 * @param message - 人类可读描述
 */
export function listResponse<T = unknown>(list: T[], message = '查询成功') {
  return { code: 200, message, data: list }
}

/**
 * 删除成功响应（200 OK）
 * @param message - 人类可读描述，默认 "删除成功"
 */
export function deleted(message = '删除成功') {
  return { code: 200, message }
}
