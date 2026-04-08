/**
 * 统一错误类
 */
export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public code?: string,
  ) {
    super(message)
    this.name = 'AppError'
  }

  static badRequest(message = '请求参数错误') {
    return new AppError(400, message, 'BAD_REQUEST')
  }

  static unauthorized(message = '未登录或 Token 已过期') {
    return new AppError(401, message, 'UNAUTHORIZED')
  }

  static forbidden(message = '没有权限执行此操作') {
    return new AppError(403, message, 'FORBIDDEN')
  }

  static notFound(message = '资源不存在') {
    return new AppError(404, message, 'NOT_FOUND')
  }

  static conflict(message = '资源冲突') {
    return new AppError(409, message, 'CONFLICT')
  }

  static tooManyRequests(message = '请求过于频繁，请稍后再试') {
    return new AppError(429, message, 'TOO_MANY_REQUESTS')
  }

  static internal(message = '服务器内部错误') {
    return new AppError(500, message, 'INTERNAL_ERROR')
  }
}
