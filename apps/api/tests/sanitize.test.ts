/**
 * 认证中间件 — 单元测试
 */
import { describe, it, expect } from "vitest"

// 测试 XSS 检测函数（纯函数，无外部依赖）
import { detectXSS } from "../src/middleware/sanitize"

describe("XSS 检测", () => {
  it("应检测到 <script> 标签", () => {
    expect(detectXSS("<script>alert(1)</script>")).toBe(true)
    expect(detectXSS("<SCRIPT>alert(1)</SCRIPT>")).toBe(true)
    expect(detectXSS("hello <script src=\"evil.js\">")).toBe(true)
  })

  it("应检测到 javascript: 协议", () => {
    expect(detectXSS("javascript:alert(1)")).toBe(true)
    expect(detectXSS("JAVASCRIPT:alert(1)")).toBe(true)
  })

  it("应检测到事件处理器", () => {
    expect(detectXSS("onclick=alert(1)")).toBe(true)
    expect(detectXSS("onerror=alert(1)")).toBe(true)
    expect(detectXSS("onmouseover=alert(1)")).toBe(true)
  })

  it("应检测到 iframe/object/embed", () => {
    expect(detectXSS("<iframe src=\"evil.com\">")).toBe(true)
    expect(detectXSS("<object data=\"evil.swf\">")).toBe(true)
    expect(detectXSS("<embed src=\"evil.swf\">")).toBe(true)
  })

  it("应检测到 data:text/html", () => {
    expect(detectXSS("data:text/html,<h1>test</h1>")).toBe(true)
  })

  it("正常文本应通过检测", () => {
    expect(detectXSS("Hello World")).toBe(false)
    expect(detectXSS("这是一段正常的中文内容")).toBe(false)
    expect(detectXSS("price: $100.00")).toBe(false)
    expect(detectXSS("https://example.com/path")).toBe(false)
    expect(detectXSS("12345")).toBe(false)
    expect(detectXSS("")).toBe(false)
  })

  it("包含 script 子串但非攻击的内容应通过", () => {
    // "description" 包含 "script" 但不匹配 <script 模式
    expect(detectXSS("This is a description")).toBe(false)
    // "subscription" 包含 "script"
    expect(detectXSS("subscription plan")).toBe(false)
  })
})

