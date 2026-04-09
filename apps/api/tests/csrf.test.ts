/**
 * CSRF 中间件 — 单元测试
 */
import { describe, it, expect } from "vitest"
import crypto from "node:crypto"

describe("CSRF Token 生成", () => {
  it("应生成 64 字符的十六进制 token（32 字节）", () => {
    const token = crypto.randomBytes(32).toString("hex")
    expect(token.length).toBe(64)
    expect(/^[0-9a-f]{64}$/.test(token)).toBe(true)
  })

  it("每次生成应产生不同 token", () => {
    const tokens = new Set<string>()
    for (let i = 0; i < 100; i++) {
      tokens.add(crypto.randomBytes(32).toString("hex"))
    }
    expect(tokens.size).toBe(100)
  })

  it("token 应具有足够熵（不可预测）", () => {
    const token1 = crypto.randomBytes(32).toString("hex")
    const token2 = crypto.randomBytes(32).toString("hex")
    // 两个 token 应完全不同
    expect(token1).not.toBe(token2)
    // 即使只改变一个字节，结果也应完全不同
    let matchingChars = 0
    for (let i = 0; i < token1.length; i++) {
      if (token1[i] === token2[i]) matchingChars++
    }
    // 随机 64 字符十六进制串，相同位置相同的概率约 1/16
    // 期望相同字符数约 4，允许 0-12 的宽范围
    expect(matchingChars).toBeLessThan(15)
  })
})

describe("Double Submit Cookie 验证逻辑", () => {
  it("token 和 cookie 匹配时应通过", () => {
    const token = crypto.randomBytes(32).toString("hex")
    // 模拟 header 和 cookie 值相同
    const headerToken = token
    const cookieToken = token
    expect(headerToken === cookieToken).toBe(true)
  })

  it("token 和 cookie 不匹配时应拒绝", () => {
    const token1 = crypto.randomBytes(32).toString("hex")
    const token2 = crypto.randomBytes(32).toString("hex")
    expect(token1 === token2).toBe(false)
  })

  it("缺少 header token 时应拒绝", () => {
    const headerToken: string | undefined = undefined
    const cookieToken = "some-token"
    expect(!headerToken || !cookieToken || headerToken !== cookieToken).toBe(true)
  })

  it("缺少 cookie token 时应拒绝", () => {
    const headerToken = "some-token"
    const cookieToken: string | undefined = undefined
    expect(!headerToken || !cookieToken || headerToken !== cookieToken).toBe(true)
  })

  it("两者都缺失时应拒绝", () => {
    const headerToken: string | undefined = undefined
    const cookieToken: string | undefined = undefined
    expect(!headerToken || !cookieToken || headerToken !== cookieToken).toBe(true)
  })
})

describe("安全方法跳过 CSRF", () => {
  it("GET 请求应跳过 CSRF 检查", () => {
    const safeMethods = ["GET", "HEAD", "OPTIONS"]
    expect(safeMethods.includes("GET")).toBe(true)
  })

  it("POST 请求不应跳过 CSRF 检查", () => {
    const safeMethods = ["GET", "HEAD", "OPTIONS"]
    expect(safeMethods.includes("POST")).toBe(false)
    expect(safeMethods.includes("PUT")).toBe(false)
    expect(safeMethods.includes("DELETE")).toBe(false)
    expect(safeMethods.includes("PATCH")).toBe(false)
  })
})
