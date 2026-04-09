/**
 * 环境变量校验 — 单元测试
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

describe('env validation', () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    process.env = { ...originalEnv }
  })

  it('缺少必填变量应退出', async () => {
    delete process.env.DATABASE_URL
    delete process.env.JWT_SECRET
    delete process.env.ENCRYPTION_KEY

    // 动态导入以重新执行模块
    vi.resetModules()
    const { validateEnv } = await import('../src/config/env')

    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never)
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    validateEnv()

    expect(exitSpy).toHaveBeenCalledWith(1)
    expect(errorSpy).toHaveBeenCalled()

    exitSpy.mockRestore()
    errorSpy.mockRestore()
  })

  it('所有必填变量齐全应通过', async () => {
    process.env.DATABASE_URL = 'mysql://user:pass@localhost:3306/test'
    process.env.JWT_SECRET = 'a'.repeat(32)
    process.env.ENCRYPTION_KEY = 'b'.repeat(32)

    vi.resetModules()
    const { validateEnv } = await import('../src/config/env')

    const env = validateEnv()
    expect(env.DATABASE_URL).toBe('mysql://user:pass@localhost:3306/test')
    expect(env.JWT_SECRET).toHaveLength(32)
    expect(env.PORT).toBe(3000) // 默认值
    expect(env.NODE_ENV).toBe('development') // 默认值
  })

  it('可选变量应有默认值', async () => {
    process.env.DATABASE_URL = 'mysql://user:pass@localhost:3306/test'
    process.env.JWT_SECRET = 'a'.repeat(32)
    process.env.ENCRYPTION_KEY = 'b'.repeat(32)

    vi.resetModules()
    const { getEnv } = await import('../src/config/env')

    // 重置单例
    const env = getEnv()
    expect(env.LOG_LEVEL).toBe('info')
    expect(env.UPLOAD_MAX_SIZE).toBe(50)
    expect(env.DB_POOL_SIZE).toBe(10)
  })
})
