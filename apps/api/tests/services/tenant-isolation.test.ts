/**
 * 租户隔离 + 限流 + CSRF 集成测试
 *
 * 测试核心安全中间件的行为正确性
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

// ---- Mock logger ----
vi.mock('../../src/utils/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

describe('TenantMiddleware 租户隔离', () => {
  let tenantMiddleware: ReturnType<typeof import('../../src/middleware/tenant').tenantMiddleware>
  let createTenantPrismaMiddleware: typeof import('../../src/middleware/tenant').createTenantPrismaMiddleware
  let getCurrentTenantId: typeof import('../../src/middleware/tenant').getCurrentTenantId

  beforeEach(async () => {
    vi.clearAllMocks()
    const mod = await import('../../src/middleware/tenant')
    tenantMiddleware = mod.tenantMiddleware()
    createTenantPrismaMiddleware = mod.createTenantPrismaMiddleware
    getCurrentTenantId = mod.getCurrentTenantId
  })

  describe('createTenantPrismaMiddleware', () => {
    it('对 tenant 模型的 findMany 注入 tenantId', async () => {
      const mw = createTenantPrismaMiddleware()
      const next = vi.fn().mockResolvedValue('result')

      // 模拟在租户上下文中运行
      const { tenantContext } = await import('../../src/middleware/tenant')
      await tenantContext.run({ tenantId: 'tenant-A', tenantSlug: 'tenant-A', plan: 'free' }, async () => {
        const params = { model: 'Article', action: 'findMany', args: { where: { status: 1 } } }
        await mw(params, next)

        expect(params.args.where).toEqual({ status: 1, tenantId: 'tenant-A' })
        expect(next).toHaveBeenCalledWith(params)
      })
    })

    it('对 create 操作注入 tenantId 到 data', async () => {
      const mw = createTenantPrismaMiddleware()
      const next = vi.fn().mockResolvedValue('created')

      const { tenantContext } = await import('../../src/middleware/tenant')
      await tenantContext.run({ tenantId: 'tenant-B', tenantSlug: 'tenant-B', plan: 'free' }, async () => {
        const params = {
          model: 'Article',
          action: 'create',
          args: { data: { title: 'Test', slug: 'test' } },
        }
        await mw(params, next)

        expect(params.args.data).toEqual({ title: 'Test', slug: 'test', tenantId: 'tenant-B' })
      })
    })

    it('对 update 操作在 where 中注入 tenantId', async () => {
      const mw = createTenantPrismaMiddleware()
      const next = vi.fn().mockResolvedValue('updated')

      const { tenantContext } = await import('../../src/middleware/tenant')
      await tenantContext.run({ tenantId: 'tenant-C', tenantSlug: 'tenant-C', plan: 'free' }, async () => {
        const params = {
          model: 'Article',
          action: 'update',
          args: { where: { id: 'art-1' }, data: { title: 'Updated' } },
        }
        await mw(params, next)

        expect(params.args.where).toEqual({ id: 'art-1', tenantId: 'tenant-C' })
      })
    })

    it('findUnique 重写为 findFirst 并注入 tenantId', async () => {
      const mw = createTenantPrismaMiddleware()
      const next = vi.fn().mockResolvedValue('found')

      const { tenantContext } = await import('../../src/middleware/tenant')
      await tenantContext.run({ tenantId: 'tenant-D', tenantSlug: 'tenant-D', plan: 'free' }, async () => {
        const params = {
          model: 'Article',
          action: 'findUnique',
          args: { where: { id: 'art-1' } },
        }
        await mw(params, next)

        // 应重写为 findFirst
        expect(params.action).toBe('findFirst')
        expect(params.args.where).toEqual({ id: 'art-1', tenantId: 'tenant-D' })
      })
    })

    it('default 租户不注入 tenantId（单租户模式）', async () => {
      const mw = createTenantPrismaMiddleware()
      const next = vi.fn().mockResolvedValue('result')

      const { tenantContext } = await import('../../src/middleware/tenant')
      await tenantContext.run({ tenantId: 'default', tenantSlug: 'default', plan: 'free' }, async () => {
        const params = { model: 'Article', action: 'findMany', args: { where: {} } }
        await mw(params, next)

        // default 租户不应注入 tenantId
        expect(params.args.where).toEqual({})
      })
    })

    it('upsert 操作在 where 和 create 中注入 tenantId', async () => {
      const mw = createTenantPrismaMiddleware()
      const next = vi.fn().mockResolvedValue('upserted')

      const { tenantContext } = await import('../../src/middleware/tenant')
      await tenantContext.run({ tenantId: 'tenant-E', tenantSlug: 'tenant-E', plan: 'free' }, async () => {
        const params = {
          model: 'SystemConfig',
          action: 'upsert',
          args: {
            where: { key: 'site_name' },
            update: { value: 'New Name' },
            create: { key: 'site_name', value: 'My Site' },
          },
        }
        await mw(params, next)

        expect(params.args.where).toEqual({ key: 'site_name', tenantId: 'tenant-E' })
        expect(params.args.create).toEqual({ key: 'site_name', value: 'My Site', tenantId: 'tenant-E' })
        // update 不应注入 tenantId
        expect(params.args.update).toEqual({ value: 'New Name' })
      })
    })

    it('非租户模型不注入 tenantId', async () => {
      const mw = createTenantPrismaMiddleware()
      const next = vi.fn().mockResolvedValue('result')

      const { tenantContext } = await import('../../src/middleware/tenant')
      await tenantContext.run({ tenantId: 'tenant-F', tenantSlug: 'tenant-F', plan: 'free' }, async () => {
        const params = { model: 'NonTenantModel', action: 'findMany', args: { where: {} } }
        await mw(params, next)

        // 非租户模型应直接透传
        expect(params.args.where).toEqual({})
      })
    })
  })
})

describe('RateLimiter 限流', () => {
  it('rateLimiter 导出可用', async () => {
    const mod = await import('../../src/middleware/rate-limit')
    expect(typeof mod.rateLimiter).toBe('function')
    expect(typeof mod.strictRateLimiter).toBe('function')
  })

  it('rateLimiter 返回 Hono 中间件函数', async () => {
    const { rateLimiter } = await import('../../src/middleware/rate-limit')
    const middleware = rateLimiter()
    expect(typeof middleware).toBe('function')
  })
})

describe('CSRF 防护', () => {
  it('csrfGuard 导出可用', async () => {
    const mod = await import('../../src/middleware/csrf')
    expect(typeof mod.csrfGuard).toBe('function')
    expect(typeof mod.csrfTokenEndpoint).toBe('function')
  })

  it('GET 请求跳过 CSRF 验证', async () => {
    const { csrfGuard } = await import('../../src/middleware/csrf')
    const guard = csrfGuard()

    const mockCtx = {
      req: { method: 'GET', header: vi.fn() },
      json: vi.fn(),
    }
    const next = vi.fn()

    await guard(mockCtx as any, next)
    expect(next).toHaveBeenCalled()
    expect(mockCtx.json).not.toHaveBeenCalled()
  })

  it('POST 请求缺少 CSRF token 返回 403', async () => {
    const { csrfGuard } = await import('../../src/middleware/csrf')
    const guard = csrfGuard()

    const mockCtx = {
      req: {
        method: 'POST',
        header: vi.fn().mockReturnValue(undefined),
      },
      json: vi.fn().mockReturnValue('response'),
    }
    const next = vi.fn()

    const result = await guard(mockCtx as any, next)
    expect(mockCtx.json).toHaveBeenCalledWith({ code: 403, message: 'CSRF 验证失败' }, 403)
    expect(next).not.toHaveBeenCalled()
  })
})
