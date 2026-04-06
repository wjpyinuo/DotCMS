/**
 * Qidot CMS — 统一业务错误类
 * 
 * 所有业务错误通过 AppError 抛出，全局错误处理器统一格式化
 * 支持错误码、HTTP 状态码、业务数据
 */

export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly data: unknown;

  constructor(
    message: string,
    statusCode = 500,
    code = 'INTERNAL_ERROR',
    data: unknown = null,
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.data = data;
    Error.captureStackTrace(this, this.constructor);
  }

  // ================================================================
  // 工厂方法 — 常用错误快捷方式
  // ================================================================

  static badRequest(message = '请求参数错误', data?: unknown): AppError {
    return new AppError(message, 400, 'BAD_REQUEST', data);
  }

  static unauthorized(message = '未登录或登录已过期'): AppError {
    return new AppError(message, 401, 'UNAUTHORIZED');
  }

  static forbidden(message = '没有操作权限'): AppError {
    return new AppError(message, 403, 'FORBIDDEN');
  }

  static notFound(message = '资源不存在'): AppError {
    return new AppError(message, 404, 'NOT_FOUND');
  }

  static conflict(message = '资源冲突', data?: unknown): AppError {
    return new AppError(message, 409, 'CONFLICT', data);
  }

  static tooManyRequests(message = '请求过于频繁，请稍后再试'): AppError {
    return new AppError(message, 429, 'TOO_MANY_REQUESTS');
  }

  static internal(message = '服务器内部错误'): AppError {
    return new AppError(message, 500, 'INTERNAL_ERROR');
  }

  // ================================================================
  // 业务错误码
  // ================================================================

  static business(code: string, message: string, data?: unknown): AppError {
    return new AppError(message, 400, code, data);
  }

  /** 密码强度不足 */
  static weakPassword(): AppError {
    return AppError.business(
      'WEAK_PASSWORD',
      '密码至少8位，包含大小写字母和数字',
    );
  }

  /** 用户名已存在 */
  static usernameTaken(username: string): AppError {
    return AppError.conflict('用户名已存在', { field: 'username', value: username });
  }

  /** 邮箱已注册 */
  static emailTaken(email: string): AppError {
    return AppError.conflict('邮箱已注册', { field: 'email', value: email });
  }

  /** 登录失败次数过多 */
  static loginLocked(minutes = 15): AppError {
    return new AppError(
      `登录失败次数过多，请 ${minutes} 分钟后再试`,
      429,
      'LOGIN_LOCKED',
    );
  }

  /** Token 过期 */
  static tokenExpired(): AppError {
    return new AppError('登录已过期，请重新登录', 401, 'TOKEN_EXPIRED');
  }

  /** CSRF 令牌无效 */
  static csrfInvalid(): AppError {
    return new AppError('安全验证失败，请刷新页面重试', 403, 'CSRF_INVALID');
  }
}
