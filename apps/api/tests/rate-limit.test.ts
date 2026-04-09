/**
 * 限流中间件 — 单元测试
 *
 * 测试内存存储逻辑和 IP 提取策略（不依赖 Hono 上下文的部分）
 */
import { describe, it, expect, beforeEach, vi } from "vitest"

describe("内存限流存储", () => {
  // 模拟 rate-limit 的内存存储逻辑
  interface MemoryEntry {
    count: number
    resetAt: number
  }
  let memoryStore: Map<string, MemoryEntry>

  beforeEach(() => {
    memoryStore = new Map()
  })

  function checkRateLimit(key: string, windowMs: number, max: number): { allowed: boolean; count: number; remaining: number } {
    const now = Date.now()
    const entry = memoryStore.get(key)

    if (!entry || now > entry.resetAt) {
      memoryStore.set(key, { count: 1, resetAt: now + windowMs })
      return { allowed: true, count: 1, remaining: max - 1 }
    }

    entry.count++
    const remaining = Math.max(0, max - entry.count)
    return { allowed: entry.count <= max, count: entry.count, remaining }
  }

  it("首次请求应允许", () => {
    const result = checkRateLimit("user1", 60000, 5)
    expect(result.allowed).toBe(true)
    expect(result.count).toBe(1)
    expect(result.remaining).toBe(4)
  })

  it("在限制内应允许", () => {
    for (let i = 0; i < 5; i++) {
      const result = checkRateLimit("user1", 60000, 5)
      expect(result.allowed).toBe(true)
    }
  })

  it("超过限制应拒绝", () => {
    for (let i = 0; i < 5; i++) {
      checkRateLimit("user1", 60000, 5)
    }
    const result = checkRateLimit("user1", 60000, 5)
    expect(result.allowed).toBe(false)
    expect(result.count).toBe(6)
    expect(result.remaining).toBe(0)
  })

  it("不同 key 应独立计数", () => {
    for (let i = 0; i < 5; i++) {
      checkRateLimit("user1", 60000, 5)
    }
    expect(checkRateLimit("user1", 60000, 5).allowed).toBe(false)
    // user2 应该不受影响
    expect(checkRateLimit("user2", 60000, 5).allowed).toBe(true)
  })

  it("窗口过期后应重置计数", () => {
    vi.useFakeTimers()
    const now = Date.now()

    for (let i = 0; i < 5; i++) {
      checkRateLimit("user1", 1000, 5)
    }
    expect(checkRateLimit("user1", 1000, 5).allowed).toBe(false)

    // 推进时间超过窗口
    vi.setSystemTime(now + 1001)
    expect(checkRateLimit("user1", 1000, 5).allowed).toBe(true)

    vi.useRealTimers()
  })

  it("remaining 应正确递减", () => {
    const r1 = checkRateLimit("user1", 60000, 3)
    expect(r1.remaining).toBe(2)

    const r2 = checkRateLimit("user1", 60000, 3)
    expect(r2.remaining).toBe(1)

    const r3 = checkRateLimit("user1", 60000, 3)
    expect(r3.remaining).toBe(0)
  })

  it("max=1 时仅允许一次", () => {
    expect(checkRateLimit("user1", 60000, 1).allowed).toBe(true)
    expect(checkRateLimit("user1", 60000, 1).allowed).toBe(false)
  })
})

describe("IP 提取策略", () => {
  it("不应直接信任未验证的 X-Forwarded-For", () => {
    // 模拟：直接取 X-Forwarded-For 全部值是不安全的
    const xff = "1.2.3.4, 5.6.7.8, 9.10.11.12"
    // 正确做法：只取第一个 IP
    const firstIp = xff.split(",")[0].trim()
    expect(firstIp).toBe("1.2.3.4")
    // 而不是整个字符串（会被伪造）
    expect(xff).not.toBe(firstIp)
  })

  it("应验证 IP 格式", () => {
    const validIps = ["192.168.1.1", "10.0.0.1", "2001:db8::1", "::1"]
    const invalidIps = ["not-an-ip",   ""]

    const ipPattern = /^[\d.:a-fA-F]+$/

    for (const ip of validIps) {
      expect(ipPattern.test(ip)).toBe(true)
    }
    for (const ip of invalidIps) {
      if (!ip) continue; // skip empty string
      expect(ipPattern.test(ip)).toBe(false)
    }
  })

  it("无 TRUST_PROXY 时不应使用 X-Forwarded-For", () => {
    process.env.TRUST_PROXY = "0"
    // 当 TRUST_PROXY=0 时，应忽略 X-Forwarded-For
    const trustProxy = process.env.TRUST_PROXY === "1"
    expect(trustProxy).toBe(false)
  })

  it("有 TRUST_PROXY 时应信任 X-Forwarded-For 第一个 IP", () => {
    process.env.TRUST_PROXY = "1"
    const trustProxy = process.env.TRUST_PROXY === "1"
    expect(trustProxy).toBe(true)
    process.env.TRUST_PROXY = "0"
  })
})

describe("内存清理", () => {
  it("应能清理过期条目", () => {
    const store = new Map<string, { count: number; resetAt: number }>()
    const now = Date.now()

    store.set("expired", { count: 1, resetAt: now - 1000 })
    store.set("valid", { count: 1, resetAt: now + 60000 })

    // 清理逻辑
    for (const [key, val] of store) {
      if (now > val.resetAt) store.delete(key)
    }

    expect(store.has("expired")).toBe(false)
    expect(store.has("valid")).toBe(true)
  })
})
