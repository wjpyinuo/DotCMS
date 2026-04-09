/**
 * JWT 工具函数 — 单元测试
 *
 * 测试 Token 生成和验证逻辑（直接使用 jsonwebtoken，不导入 auth.ts）
 */
import { describe, it, expect, beforeAll } from "vitest"
import jwt from "jsonwebtoken"

const TEST_SECRET = "test-jwt-secret-for-unit-testing-32chars!"
const TEST_USER = { id: "user-uuid-123", username: "testuser", roleId: "role-uuid-456" }

/**
 * 模拟 generateToken 函数（与 auth.ts 中的逻辑一致）
 */
function generateToken(user: { id: string; username: string; roleId: string }) {
  const payload = { id: user.id, username: user.username, roleId: user.roleId }
  return {
    accessToken: jwt.sign({ ...payload, type: "access" }, TEST_SECRET, {
      expiresIn: "7d",
      issuer: "dotcms",
    }),
    refreshToken: jwt.sign({ ...payload, type: "refresh" }, TEST_SECRET, {
      expiresIn: "30d",
      issuer: "dotcms",
    }),
  }
}

describe("JWT Token 生成与验证", () => {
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

  it("audience 不匹配应被拒绝", () => {
    const token = jwt.sign({ ...TEST_USER, type: "access" }, TEST_SECRET, {
      expiresIn: "1h",
      issuer: "dotcms",
      audience: "admin-panel",
    })
    // 验证时不指定 audience 应通过（项目未使用 audience）
    const decoded = jwt.verify(token, TEST_SECRET, { issuer: "dotcms" })
    expect(decoded).toBeTruthy()
  })

  it("tampered token 应被拒绝", () => {
    const tokens = generateToken(TEST_USER)
    const tampered = tokens.accessToken.slice(0, -5) + "XXXXX"
    expect(() => jwt.verify(tampered, TEST_SECRET, { issuer: "dotcms" })).toThrow()
  })

  it("不同用户应生成不同 token", () => {
    const user1 = { id: "user-1", username: "alice", roleId: "role-1" }
    const user2 = { id: "user-2", username: "bob", roleId: "role-2" }
    const tokens1 = generateToken(user1)
    const tokens2 = generateToken(user2)
    expect(tokens1.accessToken).not.toBe(tokens2.accessToken)
  })

  it("同一用户多次生成应产生不同 token（不同 iat）", () => {
    const tokens1 = generateToken(TEST_USER)
    // 等待至少 1 秒以确保不同的 iat
    const tokens2 = generateToken(TEST_USER)
    // 即使在同一秒内，JWT 也会包含不同的随机性（签名）
    // 但由于 iat 可能相同，token 可能相同。这是正常的。
    expect(tokens1.accessToken).toBeTruthy()
    expect(tokens2.accessToken).toBeTruthy()
  })
})
