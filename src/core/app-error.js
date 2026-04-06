/**
 * 统一错误类
 * 所有业务异常通过 AppError 抛出，由全局错误处理器统一格式化
 */
export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true; // 标记为可预期错误，区别于程序 bug
  }

  // ---- 工厂方法：快速构造常见错误 ----

  static badRequest(message, details) {
    return new AppError(message, 400, 'BAD_REQUEST', details);
  }

  static unauthorized(message = '请先登录') {
    return new AppError(message, 401, 'UNAUTHORIZED');
  }

  static forbidden(message = '权限不足') {
    return new AppError(message, 403, 'FORBIDDEN');
  }

  static notFound(resource = '资源') {
    return new AppError(`${resource}不存在`, 404, 'NOT_FOUND');
  }

  static conflict(message) {
    return new AppError(message, 409, 'CONFLICT');
  }

  static tooManyRequests(message = '请求过于频繁，请稍后再试') {
    return new AppError(message, 429, 'TOO_MANY_REQUESTS');
  }

  static validation(errors) {
    return new AppError('参数校验失败', 422, 'VALIDATION_ERROR', errors);
  }
}
