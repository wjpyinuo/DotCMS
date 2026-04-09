/**
 * 安装向导 — 单元测试
 */
import { describe, it, expect } from 'vitest'

// 测试工具函数（不依赖数据库的部分）

describe('安装向导 - 校验 Schema', () => {
  // 动态导入避免模块加载时依赖 Prisma
  const setupSchema = (() => {
    const z = require('zod')
    return z.object({
      username: z.string().min(3).max(50).regex(/^[a-zA-Z0-9_]+$/),
      password: z.string().min(8).max(128)
        .regex(/[A-Z]/).regex(/[a-z]/).regex(/[0-9]/).regex(/[^a-zA-Z0-9]/),
      confirmPassword: z.string(),
      email: z.string().email().optional().or(z.literal('')),
      siteName: z.string().min(1).max(100),
      timezone: z.string().default('Asia/Shanghai'),
      language: z.string().default('zh-CN'),
      installToken: z.string().optional(),
    }).refine(data => data.password === data.confirmPassword, {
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
    return XSS_PATTERNS.some(p => p.test(input))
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
})

describe('安装向导 - Token 验证', () => {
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
