/**
 * JWT 工具函数 — 单元测试
 *
 * 测试 Token 生成和 Cookie 设置逻辑（不依赖数据库的部分）
 */
import { describe, it, expect, beforeAll } from "vitest"
import jwt from "jsonwebtoken"

const TEST_SECRET = "test-jwt-secret-for-unit-testing-32chars!"
const TEST_USER = { id: "user-uuid-123", username: "testuser", roleId: "role-uuid-456" }

beforeAll(() => {
  process.env.JWT_SECRET = TEST_SECRET
  process.env.JWT_EXPIRES = "7d"
})

describe("JWT Token 生成与验证", () => {
  // 动态导入以使用已设置的环境变量
  let generateToken: typeof import("../src/middleware/auth").generateToken

  beforeAll(async () => {
    const mod = await import("../src/middleware/auth")
    generateToken = mod.generateToken
  })

  it("应生成 accessToken 和 refreshToken", () => {
    const tokens = generateToken(TEST_USER)
    expect(tokens.accessToken).toBeTruthy()
    expect(tokens.refreshToken).toBeTruthy()
    expect(tokens.accessToken).not.toBe(tokens.refreshToken)
  })

  it("accessToken 应包含正确的 payload", () => {
    const tokens = generateToken(TEST_USER)
    const decoded = jwt.verify(tokens.accessToken, TEST_SECRET, { issuer: "dotcms" }) as any
    expect(decoded.id).toBe(TEST_USER.id)
    expect(decoded.username).toBe(TEST_USER.username)
    expect(decoded.roleId).toBe(TEST_USER.roleId)
    expect(decoded.type).toBe("access")
  })

  it("refreshToken 应标记为 refresh 类型", () => {
    const tokens = generateToken(TEST_USER)
    const decoded = jwt.verify(tokens.refreshToken, TEST_SECRET, { issuer: "dotcms" }) as any
    expect(decoded.type).toBe("refresh")
  })

  it("accessToken 不应接受 refresh 类型", () => {
    const tokens = generateToken(TEST_USER)
    const decoded = jwt.verify(tokens.accessToken, TEST_SECRET, { issuer: "dotcms" }) as any
    expect(decoded.type).not.toBe("refresh")
  })

  it("过期 Token 应抛出 TokenExpiredError", () => {
    const expiredToken = jwt.sign({ ...TEST_USER, type: "access" }, TEST_SECRET, {
      expiresIn: "0s",
      issuer: "dotcms",
    })
    expect(() => jwt.verify(expiredToken, TEST_SECRET, { issuer: "dotcms" })).toThrow(jwt.TokenExpiredError)
  })

  it("错误密钥签名的 Token 应抛出 JsonWebTokenError", () => {
    const badToken = jwt.sign({ ...TEST_USER, type: "access" }, "wrong-secret", {
      expiresIn: "1h",
      issuer: "dotcms",
    })
    expect(() => jwt.verify(badToken, TEST_SECRET, { issuer: "dotcms" })).toThrow(jwt.JsonWebTokenError)
  })

  it("错误 issuer 的 Token 应被拒绝", () => {
    const wrongIssuerToken = jwt.sign({ ...TEST_USER, type: "access" }, TEST_SECRET, {
      expiresIn: "1h",
      issuer: "wrong-issuer",
    })
    expect(() => jwt.verify(wrongIssuerToken, TEST_SECRET, { issuer: "dotcms" })).toThrow(jwt.JsonWebTokenError)
  })
})

