/**
 * AppError 工具类 — 单元测试
 */
import { describe, it, expect } from "vitest"
import { AppError } from "../src/utils/errors"

describe("AppError", () => {
  it("badRequest 应返回 400", () => {
    const err = AppError.badRequest("参数无效")
    expect(err).toBeInstanceOf(AppError)
    expect(err).toBeInstanceOf(Error)
    expect(err.statusCode).toBe(400)
    expect(err.message).toBe("参数无效")
    expect(err.errorCode).toBe("BAD_REQUEST")
    expect(err.name).toBe("AppError")
  })

  it("unauthorized 应返回 401", () => {
    const err = AppError.unauthorized()
    expect(err.statusCode).toBe(401)
    expect(err.errorCode).toBe("UNAUTHORIZED")
    expect(err.message).toBe("未登录或 Token 已过期")
  })

  it("forbidden 应返回 403", () => {
    const err = AppError.forbidden()
    expect(err.statusCode).toBe(403)
    expect(err.errorCode).toBe("FORBIDDEN")
  })

  it("notFound 应返回 404", () => {
    const err = AppError.notFound("文章不存在")
    expect(err.statusCode).toBe(404)
    expect(err.message).toBe("文章不存在")
    expect(err.errorCode).toBe("NOT_FOUND")
  })

  it("conflict 应返回 409", () => {
    const err = AppError.conflict()
    expect(err.statusCode).toBe(409)
    expect(err.errorCode).toBe("CONFLICT")
  })

  it("tooManyRequests 应返回 429", () => {
    const err = AppError.tooManyRequests()
    expect(err.statusCode).toBe(429)
    expect(err.errorCode).toBe("TOO_MANY_REQUESTS")
  })

  it("internal 应返回 500", () => {
    const err = AppError.internal()
    expect(err.statusCode).toBe(500)
    expect(err.errorCode).toBe("INTERNAL_ERROR")
  })

  it("自定义 message 应覆盖默认值", () => {
    const err = AppError.notFound("用户不存在")
    expect(err.message).toBe("用户不存在")
  })

  it("默认 message 应正确设置", () => {
    const err = AppError.badRequest()
    expect(err.message).toBe("请求参数错误")
  })
})

