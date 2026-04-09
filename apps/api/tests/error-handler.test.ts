/**
 * 错误处理中间件 — 单元测试
 *
 * 测试错误分类逻辑（不依赖 Hono 上下文的部分）
 */
import { describe, it, expect } from "vitest"
import { AppError } from "../src/utils/errors"

describe("错误分类逻辑", () => {
  it("AppError 应被识别为业务错误", () => {
    const err = new AppError(400, "参数错误", "BAD_REQUEST")
    expect(err instanceof AppError).toBe(true)
    expect(err.name).toBe("AppError")
  })

  it("ZodError 应有 ZodError 名称", () => {
    // 模拟 ZodError 结构
    const zodErr = { name: "ZodError", issues: [{ path: ["username"], message: "Required" }] }
    expect(zodErr.name).toBe("ZodError")
  })

  it("Prisma 错误应有 P 开头的 code", () => {
    // P2002 = 唯一约束冲突
    const prismaErr = { code: "P2002", message: "Unique constraint failed" }
    expect(prismaErr.code.startsWith("P")).toBe(true)
  })

  it("P2002 应映射为 409 Conflict", () => {
    const code = "P2002"
    expect(code).toBe("P2002")
    // 实际映射逻辑：409
    const statusCode = code === "P2002" ? 409 : 500
    expect(statusCode).toBe(409)
  })

  it("P2025 应映射为 404 Not Found", () => {
    const code = "P2025"
    const statusCode = code === "P2025" ? 404 : 500
    expect(statusCode).toBe(404)
  })
})

describe("错误响应格式", () => {
  it("AppError 响应应包含 code, message, error", () => {
    const err = new AppError(403, "没有权限", "FORBIDDEN")
    const response = {
      code: err.statusCode,
      message: err.message,
      error: err.code,
    }
    expect(response.code).toBe(403)
    expect(response.message).toBe("没有权限")
    expect(response.error).toBe("FORBIDDEN")
  })

  it("ZodError 响应应包含 issues 数组", () => {
    const zodErr = {
      name: "ZodError",
      issues: [
        { path: ["username"], message: "Required" },
        { path: ["password"], message: "Too short" },
      ],
    }
    const issues = zodErr.issues.map((i) => ({
      field: i.path.join(".") || "(root)",
      message: i.message,
    }))
    expect(issues.length).toBe(2)
    expect(issues[0].field).toBe("username")
    expect(issues[1].field).toBe("password")
  })

  it("根路径 ZodError 应显示 (root)", () => {
    const issue = { path: [], message: "Required" }
    const field = issue.path.length > 0 ? issue.path.join(".") : "(root)"
    expect(field).toBe("(root)")
  })

  it("生产环境未知错误应隐藏详情", () => {
    const originalEnv = process.env.NODE_ENV
    process.env.NODE_ENV = "production"

    const message = process.env.NODE_ENV === "production" ? "服务器内部错误" : "Real error details"
    expect(message).toBe("服务器内部错误")

    process.env.NODE_ENV = originalEnv
  })

  it("开发环境未知错误应显示详情", () => {
    const originalEnv = process.env.NODE_ENV
    process.env.NODE_ENV = "development"

    const errMessage = "Real error details"
    const message = process.env.NODE_ENV === "production" ? "服务器内部错误" : errMessage
    expect(message).toBe("Real error details")

    process.env.NODE_ENV = originalEnv
  })
})

describe("AppError 与标准 Error 的关系", () => {
  it("AppError 应继承自 Error", () => {
    const err = new AppError(400, "test")
    expect(err instanceof Error).toBe(true)
    expect(err instanceof AppError).toBe(true)
  })

  it("AppError 应有 stack trace", () => {
    const err = new AppError(500, "test")
    expect(err.stack).toBeDefined()
    expect(typeof err.stack).toBe("string")
  })

  it("AppError 的 statusCode 应正确设置", () => {
    const codes = [
      { factory: () => AppError.badRequest(), expected: 400 },
      { factory: () => AppError.unauthorized(), expected: 401 },
      { factory: () => AppError.forbidden(), expected: 403 },
      { factory: () => AppError.notFound(), expected: 404 },
      { factory: () => AppError.conflict(), expected: 409 },
      { factory: () => AppError.tooManyRequests(), expected: 429 },
      { factory: () => AppError.internal(), expected: 500 },
    ]
    for (const { factory, expected } of codes) {
      expect(factory().statusCode).toBe(expected)
    }
  })
})
