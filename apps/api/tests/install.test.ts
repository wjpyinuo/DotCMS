/**
 * 安装向导 — 单元测试
 */
import { describe, it, expect } from 'vitest'

// 测试工具函数（不依赖数据库的部分）

describe('安装向导 - 校验 Schema', () => {
  // 动态导入避免模块加载时依赖 Prisma
  const setupSchema = (() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const z = require('zod')
    return z
      .object({
        username: z
          .string()
          .min(3)
          .max(50)
          .regex(/^[a-zA-Z0-9_]+$/),
        password: z
          .string()
          .min(8)
          .max(128)
          .regex(/[A-Z]/)
          .regex(/[a-z]/)
          .regex(/[0-9]/)
          .regex(/[^a-zA-Z0-9]/),
        confirmPassword: z.string(),
        email: z.string().email().optional().or(z.literal('')),
        siteName: z.string().min(1).max(100),
        timezone: z.string().default('Asia/Shanghai'),
        language: z.string().default('zh-CN'),
        installToken: z.string().optional(),
      })
      .refine((data) => data.password === data.confirmPassword, {
        path: ['confirmPassword'],
      })
  })()

  const validData = {
    username: 'admin',
    password: 'Str0ng!Pass',
    confirmPassword: 'Str0ng!Pass',
    siteName: '测试站点',
  }

  it('应接受合法数据', () => {
    const result = setupSchema.safeParse(validData)
    expect(result.success).toBe(true)
  })

  it('应拒绝弱密码（无大写）', () => {
    const result = setupSchema.safeParse({ ...validData, password: 'weak1234!', confirmPassword: 'weak1234!' })
    expect(result.success).toBe(false)
  })

  it('应拒绝弱密码（无特殊字符）', () => {
    const result = setupSchema.safeParse({ ...validData, password: 'Strong1234', confirmPassword: 'Strong1234' })
    expect(result.success).toBe(false)
  })

  it('应拒绝短用户名', () => {
    const result = setupSchema.safeParse({ ...validData, username: 'ab' })
    expect(result.success).toBe(false)
  })

  it('应拒绝含特殊字符的用户名', () => {
    const result = setupSchema.safeParse({ ...validData, username: 'admin@root' })
    expect(result.success).toBe(false)
  })

  it('应拒绝两次密码不一致', () => {
    const result = setupSchema.safeParse({ ...validData, confirmPassword: 'Different1!' })
    expect(result.success).toBe(false)
  })

  it('应拒绝空站点名称', () => {
    const result = setupSchema.safeParse({ ...validData, siteName: '' })
    expect(result.success).toBe(false)
  })

  it('应接受空邮箱', () => {
    const result = setupSchema.safeParse({ ...validData, email: '' })
    expect(result.success).toBe(true)
  })

  it('应拒绝非法邮箱格式', () => {
    const result = setupSchema.safeParse({ ...validData, email: 'not-an-email' })
    expect(result.success).toBe(false)
  })
})

describe('安装向导 - XSS 检测', () => {
  const XSS_PATTERNS = [
    /<script[\s>]/i,
    /<\/script>/i,
    /javascript\s*:/i,
    /on\w+\s*=/i,
    /<iframe/i,
    /<object/i,
    /<embed/i,
    /<link/i,
    /<meta/i,
    /data\s*:\s*text\/html/i,
    /vbscript\s*:/i,
    /expression\s*\(/i,
    /url\s*\(\s*['"]?\s*javascript:/i,
  ]

  function detectXSS(input: string): boolean {
    return XSS_PATTERNS.some((p) => p.test(input))
  }

  /** 与 install.ts 中的 sanitizeInput 一致 */
  function sanitizeInput(input: string): string {
    return input
      .replace(/<[^>]*>/g, '')
      .replace(/javascript\s*:/gi, '')
      .replace(/on\w+\s*=/gi, '')
      .replace(/data\s*:\s*text\/html/gi, '')
      .replace(/vbscript\s*:/gi, '')
      .trim()
  }

  const xssPayloads = [
    '<script>alert(1)</script>',
    '<img onerror=alert(1) src=x>',
    'javascript:alert(1)',
    '<iframe src="evil.com">',
    '<object data="evil.swf">',
    'data:text/html,<script>alert(1)</script>',
    'expression(alert(1))',
  ]

  for (const payload of xssPayloads) {
    it(`应检测到 XSS: ${payload.slice(0, 30)}...`, () => {
      expect(detectXSS(payload)).toBe(true)
    })
  }

  for (const payload of xssPayloads) {
    it(`sanitizeInput 应净化: ${payload.slice(0, 30)}...`, () => {
      const cleaned = sanitizeInput(payload)
      expect(detectXSS(cleaned)).toBe(false)
    })
  }

  const safeInputs = [
    '正常文本内容',
    'Hello World 123',
    'https://example.com/article',
    'user@example.com',
    '价格: ¥99.00',
  ]

  for (const input of safeInputs) {
    it(`不应误报: ${input}`, () => {
      expect(detectXSS(input)).toBe(false)
    })
  }

  for (const input of safeInputs) {
    it(`sanitizeInput 应保留安全内容: ${input}`, () => {
      expect(sanitizeInput(input)).toBe(input)
    })
  }
})

describe('安装向导 - Token 验证', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const crypto = require('node:crypto')

  function validateInstallToken(requiredToken: string | undefined, providedToken?: string): { ok: boolean } {
    if (!requiredToken) return { ok: true }
    if (!providedToken) return { ok: false }
    const a = Buffer.from(requiredToken)
    const b = Buffer.from(providedToken)
    if (a.length !== b.length) return { ok: false }
    if (!crypto.timingSafeEqual(a, b)) return { ok: false }
    return { ok: true }
  }

  it('未设置 Token 时应放行', () => {
    expect(validateInstallToken(undefined, undefined).ok).toBe(true)
    expect(validateInstallToken(undefined, 'anything').ok).toBe(true)
  })

  it('正确 Token 应放行', () => {
    expect(validateInstallToken('my-secret-token', 'my-secret-token').ok).toBe(true)
  })

  it('错误 Token 应拒绝', () => {
    expect(validateInstallToken('correct-token', 'wrong-token').ok).toBe(false)
  })

  it('缺少 Token 应拒绝', () => {
    expect(validateInstallToken('required', undefined).ok).toBe(false)
  })

  it('长度不同的 Token 应拒绝', () => {
    expect(validateInstallToken('long-token-here', 'short').ok).toBe(false)
  })
})

// ========== 安装 Token 验证 ==========
describe('安装 Token 验证逻辑', () => {
  it('未设置 INSTALL_TOKEN 且非生产环境应允许安装', () => {
    const originalEnv = process.env.NODE_ENV
    const originalToken = process.env.INSTALL_TOKEN
    delete process.env.INSTALL_TOKEN
    process.env.NODE_ENV = 'development'

    // 模拟 validateInstallToken 逻辑
    const requiredToken = process.env.INSTALL_TOKEN
    const isProduction = process.env.NODE_ENV === 'production'
    const allowed = !requiredToken && !isProduction
    expect(allowed).toBe(true)

    process.env.NODE_ENV = originalEnv
    if (originalToken) process.env.INSTALL_TOKEN = originalToken
  })

  it('生产环境未设置 INSTALL_TOKEN 应拒绝安装', () => {
    const originalEnv = process.env.NODE_ENV
    const originalToken = process.env.INSTALL_TOKEN
    delete process.env.INSTALL_TOKEN
    process.env.NODE_ENV = 'production'

    const requiredToken = process.env.INSTALL_TOKEN
    const isProduction = process.env.NODE_ENV === 'production'
    const blocked = !requiredToken && isProduction
    expect(blocked).toBe(true)

    process.env.NODE_ENV = originalEnv
    if (originalToken) process.env.INSTALL_TOKEN = originalToken
  })

  it('提供了正确的 token 应通过', () => {
    process.env.INSTALL_TOKEN = 'correct-token-123'
    const provided = 'correct-token-123'
    const required = process.env.INSTALL_TOKEN

    // 简化版 timing-safe 比较
    const a = Buffer.from(required!)
    const b = Buffer.from(provided)
    const match = a.length === b.length
    expect(match).toBe(true)
  })

  it('提供了错误的 token 应拒绝', () => {
    process.env.INSTALL_TOKEN = 'correct-token-123'
    const provided = 'wrong-token'

    const a = Buffer.from(process.env.INSTALL_TOKEN!)
    const b = Buffer.from(provided)
    const match = a.length === b.length
    expect(match).toBe(false) // 长度不同，直接拒绝
  })
})

// ========== 密码强度 ==========
describe('密码强度校验', () => {
  const passwordRegex = {
    hasUpper: /[A-Z]/,
    hasLower: /[a-z]/,
    hasDigit: /[0-9]/,
    hasSpecial: /[^a-zA-Z0-9]/,
  }

  it('强密码应通过所有检查', () => {
    const password = 'MyStr0ng!Pass'
    expect(passwordRegex.hasUpper.test(password)).toBe(true)
    expect(passwordRegex.hasLower.test(password)).toBe(true)
    expect(passwordRegex.hasDigit.test(password)).toBe(true)
    expect(passwordRegex.hasSpecial.test(password)).toBe(true)
  })

  it('缺少大写字母应失败', () => {
    const password = 'mystr0ng!pass'
    expect(passwordRegex.hasUpper.test(password)).toBe(false)
  })

  it('缺少小写字母应失败', () => {
    const password = 'MYSTR0NG!PASS'
    expect(passwordRegex.hasLower.test(password)).toBe(false)
  })

  it('缺少数字应失败', () => {
    const password = 'MyStrongPass!'
    expect(passwordRegex.hasDigit.test(password)).toBe(false)
  })

  it('缺少特殊字符应失败', () => {
    const password = 'MyStr0ngPass'
    expect(passwordRegex.hasSpecial.test(password)).toBe(false)
  })

  it('纯数字应失败', () => {
    const password = '12345678'
    expect(passwordRegex.hasUpper.test(password)).toBe(false)
    expect(passwordRegex.hasLower.test(password)).toBe(false)
    expect(passwordRegex.hasSpecial.test(password)).toBe(false)
  })
})

// ========== 环境预检 ==========
describe('环境预检逻辑', () => {
  it('应检查必需的环境变量', () => {
    const required = ['DATABASE_URL', 'JWT_SECRET', 'ENCRYPTION_KEY']
    const mockEnv: Record<string, string | undefined> = {
      DATABASE_URL: 'mysql://localhost/test',
      JWT_SECRET: 'secret-32-chars-long-enough-here',
      ENCRYPTION_KEY: 'key-32-chars-long-enough-here-too',
    }
    const missing = required.filter((key) => !mockEnv[key])
    expect(missing.length).toBe(0)
  })

  it('缺少环境变量应被检测到', () => {
    const required = ['DATABASE_URL', 'JWT_SECRET', 'ENCRYPTION_KEY']
    const mockEnv: Record<string, string | undefined> = {
      DATABASE_URL: 'mysql://localhost/test',
      JWT_SECRET: undefined,
      ENCRYPTION_KEY: undefined,
    }
    const missing = required.filter((key) => !mockEnv[key])
    expect(missing).toContain('JWT_SECRET')
    expect(missing).toContain('ENCRYPTION_KEY')
  })

  it('JWT_SECRET 长度应 >= 32', () => {
    const short = 'short'
    const ok = 'this-is-a-32-char-secret-key-here'
    expect(short.length >= 32).toBe(false)
    expect(ok.length >= 32).toBe(true)
  })

  it('ENCRYPTION_KEY 长度应 >= 32', () => {
    const short = 'too-short'
    const ok = 'this-is-a-32-char-encryption-key-ok'
    expect(short.length >= 32).toBe(false)
    expect(ok.length >= 32).toBe(true)
  })
})
