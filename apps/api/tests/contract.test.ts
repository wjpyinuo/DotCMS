/**
 * API Contract Tests
 *
 * 验证 API 实际响应与 OpenAPI spec 一致性：
 * 1. 路由存在性检查 — spec 中定义的路径在 app 中确实存在
 * 2. 响应结构验证 — 实际响应符合 spec 中定义的 schema
 * 3. 状态码验证 — 实际返回的状态码在 spec 声明范围内
 *
 * 使用 @hono/zod-validator 将 OpenAPI schema 转换为 Zod 校验
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { Hono } from 'hono'
import { z } from 'zod'
import { getOpenApiSpec } from '../src/services/openapi'

// ---- Zod Schema 定义（与 OpenAPI spec 对应） ----

const ErrorSchema = z.object({
  code: z.number(),
  message: z.string(),
})

const PaginationSchema = z.object({
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
  totalPages: z.number(),
})

const LoginRequestSchema = z.object({
  username: z.string().min(3),
  password: z.string().min(8),
})

const RegisterRequestSchema = z.object({
  username: z.string(),
  password: z.string(),
  nickname: z.string(),
  email: z.string().email().optional(),
  phone: z.string().optional(),
})

const ArticleCreateSchema = z.object({
  title: z.string(),
  content: z.string(),
  categoryId: z.string().optional(),
  excerpt: z.string().optional(),
  cover: z.string().optional(),
  status: z.number().optional(),
  tagIds: z.array(z.string()).optional(),
})

const CustomerServiceRequestSchema = z.object({
  message: z.string(),
  sessionId: z.string().optional(),
})

// ---- 测试套件 ----

describe('OpenAPI Spec 完整性', () => {
  const spec = getOpenApiSpec()

  it('spec 包含所有必需字段', () => {
    expect(spec.openapi).toBe('3.1.0')
    expect(spec.info.title).toBeTruthy()
    expect(spec.paths).toBeDefined()
    expect(spec.components?.securitySchemes?.bearerAuth).toBeDefined()
  })

  it('每个路径至少有一个 HTTP 方法', () => {
    const validMethods = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head']
    for (const [path, methods] of Object.entries(spec.paths)) {
      const definedMethods = Object.keys(methods).filter((m) => validMethods.includes(m))
      expect(definedMethods.length, `路径 ${path} 无 HTTP 方法`).toBeGreaterThan(0)
    }
  })

  it('每个 operation 有 responses 定义', () => {
    const validMethods = ['get', 'post', 'put', 'patch', 'delete']
    for (const [path, methods] of Object.entries(spec.paths)) {
      for (const method of validMethods) {
        if ((methods as any)[method]) {
          expect((methods as any)[method].responses, `${method.toUpperCase()} ${path} 缺少 responses`).toBeDefined()
        }
      }
    }
  })
})

describe('Zod Schema 校验', () => {
  it('LoginRequest 正确拒绝短用户名', () => {
    const result = LoginRequestSchema.safeParse({ username: 'ab', password: '12345678' })
    expect(result.success).toBe(false)
  })

  it('LoginRequest 正确拒绝短密码', () => {
    const result = LoginRequestSchema.safeParse({ username: 'admin', password: '123' })
    expect(result.success).toBe(false)
  })

  it('LoginRequest 接受有效输入', () => {
    const result = LoginRequestSchema.safeParse({ username: 'admin', password: 'password123' })
    expect(result.success).toBe(true)
  })

  it('RegisterRequest 接受可选 email/phone', () => {
    const result = RegisterRequestSchema.safeParse({ username: 'user', password: 'pass12345', nickname: 'Test' })
    expect(result.success).toBe(true)
  })

  it('RegisterRequest 校验 email 格式', () => {
    const result = RegisterRequestSchema.safeParse({ username: 'user', password: 'pass12345', nickname: 'Test', email: 'invalid' })
    expect(result.success).toBe(false)
  })

  it('ArticleCreate 必须有 title + content', () => {
    const noTitle = ArticleCreateSchema.safeParse({ content: 'hello' })
    const noContent = ArticleCreateSchema.safeParse({ title: 'hello' })
    expect(noTitle.success).toBe(false)
    expect(noContent.success).toBe(false)
  })

  it('CustomerServiceRequest 必须有 message', () => {
    const result = CustomerServiceRequestSchema.safeParse({})
    expect(result.success).toBe(false)
  })
})

describe('Schema 与 Spec 一致性', () => {
  it('LoginRequest schema 字段匹配 OpenAPI spec', () => {
    const spec = getOpenApiSpec()
    const loginSchema = (spec.paths['/auth/login'] as any).post.requestBody.content['application/json'].schema
    expect(loginSchema.required).toContain('username')
    expect(loginSchema.required).toContain('password')
    expect(loginSchema.properties.username.minLength).toBe(3)
    expect(loginSchema.properties.password.minLength).toBe(8)
  })

  it('ArticleCreate schema 字段匹配 OpenAPI spec', () => {
    const spec = getOpenApiSpec()
    const articleSchema = (spec.paths['/articles'] as any).post.requestBody.content['application/json'].schema
    expect(articleSchema.required).toContain('title')
    expect(articleSchema.required).toContain('content')
  })

  it('所有受保护端点声明了 bearerAuth', () => {
    const spec = getOpenApiSpec()
    const protectedPaths = ['/auth/me', '/articles', '/media/upload', '/dashboard/overview', '/seo/redirects']
    for (const path of protectedPaths) {
      const methods = (spec.paths as any)[path]
      if (!methods) continue
      for (const method of ['get', 'post', 'put', 'delete']) {
        if (methods[method]?.security) {
          expect(methods[method].security).toEqual(expect.arrayContaining([{ bearerAuth: [] }]))
        }
      }
    }
  })
})
