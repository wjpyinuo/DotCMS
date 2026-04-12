/**
 * 统一错误类
 *
 * 每个错误携带 errorCode（稳定标识），前端可根据 errorCode 做 i18n 翻译和 UI 处理。
 * 服务端通过 Accept-Language 返回对应语言的消息。
 * 错误码定义在 error-codes.ts 中，是稳定的 API 契约。
 */
import { t, type Locale } from '../i18n/messages'
import { ErrorCode, type ErrorCodeType } from './error-codes'

export class AppError extends Error {
  /** 错误码（稳定，用于 i18n） */
  public readonly errorCode: ErrorCodeType

  constructor(
    public statusCode: number,
    message: string,
    errorCode: ErrorCodeType = ErrorCode.INTERNAL_ERROR,
  ) {
    super(message)
    this.name = 'AppError'
    this.errorCode = errorCode
  }

  /**
   * 获取本地化消息
   */
  toLocalizedMessage(locale: Locale = 'zh-CN'): string {
    const translated = t(this.errorCode, locale)
    return translated !== this.errorCode ? translated : this.message
  }

  /** 统一响应格式（REST + GraphQL 一致） */
  toJSON(requestId?: string) {
    return {
      code: this.statusCode,
      error: this.errorCode,
      message: this.message,
      ...(requestId ? { requestId } : {}),
    }
  }

  static badRequest(message = '请求参数错误', code: ErrorCodeType = ErrorCode.BAD_REQUEST) {
    return new AppError(400, message, code)
  }

  static unauthorized(message = '未登录或 Token 已过期', code: ErrorCodeType = ErrorCode.UNAUTHORIZED) {
    return new AppError(401, message, code)
  }

  static forbidden(message = '没有权限执行此操作', code: ErrorCodeType = ErrorCode.FORBIDDEN) {
    return new AppError(403, message, code)
  }

  static notFound(message = '资源不存在', code: ErrorCodeType = ErrorCode.NOT_FOUND) {
    return new AppError(404, message, code)
  }

  static conflict(message = '资源冲突', code: ErrorCodeType = ErrorCode.CONFLICT) {
    return new AppError(409, message, code)
  }

  static tooManyRequests(message = '请求过于频繁，请稍后再试') {
    return new AppError(429, message, ErrorCode.TOO_MANY_REQUESTS)
  }

  static internal(message = '服务器内部错误') {
    return new AppError(500, message, ErrorCode.INTERNAL_ERROR)
  }
}

/** 安全提取错误消息，无需 `as Error` 断言 */
export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
