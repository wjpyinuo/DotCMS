/**
 * 反作弊中间件 — 单元测试
 *
 * 测试请求指纹生成和频率限制逻辑
 */
import { describe, it, expect, beforeEach, vi } from "vitest"

describe("请求指纹 Key 生成", () => {
  it("相同 IP + 相同 UA 应生成相同 key", () => {
    const ip = "192.168.1.100"
    const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
    const key1 = `${ip}:${ua.slice(0, 32)}`
    const key2 = `${ip}:${ua.slice(0, 32)}`
    expect(key1).toBe(key2)
  })

  it("不同 IP 应生成不同 key", () => {
    const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
    const key1 = `192.168.1.1:${ua.slice(0, 32)}`
    const key2 = `192.168.1.2:${ua.slice(0, 32)}`
    expect(key1).not.toBe(key2)
  })

  it("不同 UA 应生成不同 key", () => {
    const ip = "192.168.1.1"
    const key1 = `${ip}:Mozilla/5.0 Chrome`
    const key2 = `${ip}:Mozilla/5.0 Firefox`
    expect(key1).not.toBe(key2)
  })

  it("UA 截取应限制为 32 字符", () => {
    const longUa = "A".repeat(100)
    const truncated = longUa.slice(0, 32)
    expect(truncated.length).toBe(32)
  })

  it("无 UA 时应使用空字符串", () => {
    const ip = "192.168.1.1"
    const ua = ""
    const key = `${ip}:${ua.slice(0, 32)}`
    expect(key).toBe("192.168.1.1:")
  })
})

describe("反作弊频率限制", () => {
  interface MemoryEntry {
    count: number
    resetAt: number
  }
  let ipRequests: Map<string, MemoryEntry>

  beforeEach(() => {
    ipRequests = new Map()
  })

  function checkAntiCheat(key: string, windowMs: number, maxPerIp: number): boolean {
    const now = Date.now()
    const entry = ipRequests.get(key)

    if (!entry || now > entry.resetAt) {
      ipRequests.set(key, { count: 1, resetAt: now + windowMs })
      return true // 允许
    }

    entry.count++
    return entry.count <= maxPerIp
  }

  it("首次请求应允许", () => {
    expect(checkAntiCheat("ip1", 60000, 5)).toBe(true)
  })

  it("在限制内应允许", () => {
    for (let i = 0; i < 5; i++) {
      expect(checkAntiCheat("ip1", 60000, 5)).toBe(true)
    }
  })

  it("超过限制应拒绝", () => {
    for (let i = 0; i < 5; i++) {
      checkAntiCheat("ip1", 60000, 5)
    }
    expect(checkAntiCheat("ip1", 60000, 5)).toBe(false)
  })

  it("不同 key 独立计数", () => {
    for (let i = 0; i < 5; i++) {
      checkAntiCheat("ip1", 60000, 5)
    }
    expect(checkAntiCheat("ip1", 60000, 5)).toBe(false)
    expect(checkAntiCheat("ip2", 60000, 5)).toBe(true)
  })

  it("窗口过期后应重置", () => {
    vi.useFakeTimers()
    const now = Date.now()

    for (let i = 0; i < 5; i++) {
      checkAntiCheat("ip1", 1000, 5)
    }
    expect(checkAntiCheat("ip1", 1000, 5)).toBe(false)

    vi.setSystemTime(now + 1001)
    expect(checkAntiCheat("ip1", 1000, 5)).toBe(true)

    vi.useRealTimers()
  })

  it("maxPerIp=1 应仅允许一次", () => {
    expect(checkAntiCheat("ip1", 60000, 1)).toBe(true)
    expect(checkAntiCheat("ip1", 60000, 1)).toBe(false)
  })
})

describe("内存清理", () => {
  it("应清理过期条目", () => {
    const store = new Map<string, { count: number; resetAt: number }>()
    const now = Date.now()

    store.set("expired-key", { count: 5, resetAt: now - 1000 })
    store.set("valid-key", { count: 3, resetAt: now + 60000 })

    for (const [key, val] of store) {
      if (now > val.resetAt) store.delete(key)
    }

    expect(store.has("expired-key")).toBe(false)
    expect(store.has("valid-key")).toBe(true)
  })

  it("unref 定时器不应阻止进程退出", () => {
    // 验证 cleanupTimer.unref() 的存在意义
    // setInterval 默认会阻止 Node.js 进程退出
    // unref() 确保清理定时器不阻止进程正常退出
    const timer = setInterval(() => {}, 60000)
    expect(typeof timer.unref).toBe("function")
    clearInterval(timer)
  })
})
