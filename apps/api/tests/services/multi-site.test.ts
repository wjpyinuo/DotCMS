/**
 * Multi-Site 测试 — 站点级数据隔离
 *
 * 覆盖：siteWhere()、createSitePrismaMiddleware()、siteContext
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../src/utils/prisma-client', () => ({
  prisma: {
    systemConfig: {
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
    },
  },
}))
vi.mock('../../src/middleware/auth', () => ({
  authGuard: vi.fn(() => async (_c: any, next: any) => next()),
  requirePermission: vi.fn(() => async (_c: any, next: any) => next()),
}))
vi.mock('../../src/utils/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }))
vi.mock('../../src/utils/errors', () => ({
  AppError: {
    conflict: (msg: string) => new Error(msg),
    notFound: (msg: string) => new Error(msg),
    badRequest: (msg: string) => new Error(msg),
  },
}))

import { siteWhere, createSitePrismaMiddleware, getCurrentSiteId, siteContext } from '../../src/services/multi-site'

describe('Multi-Site', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('siteWhere()', () => {
    it('default 站点应不添加过滤', () => {
      const mockC = { get: () => 'default' } as any
      const result = siteWhere(mockC, { status: 1 })
      expect(result).toEqual({ status: 1 })
    })

    it('null 站点应不添加过滤', () => {
      const mockC = { get: () => null } as any
      const result = siteWhere(mockC)
      expect(result).toEqual({})
    })

    it('非 default 站点应添加 siteId 条件', () => {
      const mockC = { get: () => 'blog' } as any
      const result = siteWhere(mockC, { status: 1 })
      expect(result).toEqual({ status: 1, siteId: 'blog' })
    })

    it('应保留 extra 参数', () => {
      const mockC = { get: () => 'shop' } as any
      const result = siteWhere(mockC, { deletedAt: null, categoryId: 'c1' })
      expect(result).toEqual({ deletedAt: null, categoryId: 'c1', siteId: 'shop' })
    })
  })

  describe('getCurrentSiteId()', () => {
    it('不在 siteContext 中应返回 undefined', () => {
      const result = getCurrentSiteId()
      expect(result).toBeUndefined()
    })

    it('在 siteContext 中应返回站点 ID', async () => {
      await siteContext.run({ siteId: 'blog' }, async () => {
        expect(getCurrentSiteId()).toBe('blog')
      })
    })
  })

  describe('createSitePrismaMiddleware()', () => {
    it('default 站点应直接放行', async () => {
      const middleware = createSitePrismaMiddleware()
      const next = vi.fn().mockResolvedValue('result')
      const params = { model: 'Article', action: 'findMany', args: { where: {} } }

      await siteContext.run({ siteId: 'default' }, async () => {
        const result = await middleware(params, next)
        expect(result).toBe('result')
        expect(next).toHaveBeenCalledWith(params)
      })
    })

    it('非站点模型应直接放行', async () => {
      const middleware = createSitePrismaMiddleware()
      const next = vi.fn().mockResolvedValue('result')
      const params = { model: 'OperationLog', action: 'findMany', args: { where: {} } }

      await siteContext.run({ siteId: 'blog' }, async () => {
        const result = await middleware(params, next)
        expect(result).toBe('result')
      })
    })

    it('Article findMany 应注入 siteId', async () => {
      const middleware = createSitePrismaMiddleware()
      const next = vi.fn().mockResolvedValue([])
      const params = { model: 'Article', action: 'findMany', args: { where: { status: 1 } } }

      await siteContext.run({ siteId: 'blog' }, async () => {
        await middleware(params, next)
        expect(params.args.where).toEqual({ status: 1, siteId: 'blog' })
      })
    })

    it('create 应注入 siteId 到 data', async () => {
      const middleware = createSitePrismaMiddleware()
      const next = vi.fn().mockResolvedValue({ id: '1' })
      const params = {
        model: 'Article',
        action: 'create',
        args: { data: { title: 'test', slug: 'test' } },
      }

      await siteContext.run({ siteId: 'blog' }, async () => {
        await middleware(params, next)
        expect(params.args.data).toEqual({ title: 'test', slug: 'test', siteId: 'blog' })
      })
    })

    it('createMany 应注入 siteId 到数组 data', async () => {
      const middleware = createSitePrismaMiddleware()
      const next = vi.fn().mockResolvedValue({ count: 2 })
      const params = {
        model: 'Tag',
        action: 'createMany',
        args: { data: [{ name: 'a' }, { name: 'b' }] },
      }

      await siteContext.run({ siteId: 'shop' }, async () => {
        await middleware(params, next)
        expect(params.args.data).toEqual([
          { name: 'a', siteId: 'shop' },
          { name: 'b', siteId: 'shop' },
        ])
      })
    })

    it('update 应注入 siteId 到 where', async () => {
      const middleware = createSitePrismaMiddleware()
      const next = vi.fn().mockResolvedValue({ id: '1' })
      const params = {
        model: 'Page',
        action: 'update',
        args: { where: { id: '1' }, data: { title: 'updated' } },
      }

      await siteContext.run({ siteId: 'blog' }, async () => {
        await middleware(params, next)
        expect(params.args.where).toEqual({ id: '1', siteId: 'blog' })
      })
    })

    it('delete 应注入 siteId 到 where', async () => {
      const middleware = createSitePrismaMiddleware()
      const next = vi.fn().mockResolvedValue({ id: '1' })
      const params = {
        model: 'Comment',
        action: 'delete',
        args: { where: { id: '1' } },
      }

      await siteContext.run({ siteId: 'blog' }, async () => {
        await middleware(params, next)
        expect(params.args.where).toEqual({ id: '1', siteId: 'blog' })
      })
    })

    it('findUnique 应重写为 findFirst 并注入 siteId', async () => {
      const middleware = createSitePrismaMiddleware()
      const next = vi.fn().mockResolvedValue({ id: '1' })
      const params = {
        model: 'Category',
        action: 'findUnique',
        args: { where: { slug: 'news' } },
      }

      await siteContext.run({ siteId: 'blog' }, async () => {
        await middleware(params, next)
        expect(params.action).toBe('findFirst')
        expect(params.args.where).toEqual({ slug: 'news', siteId: 'blog' })
      })
    })

    it('upsert 应注入 siteId 到 where 和 create', async () => {
      const middleware = createSitePrismaMiddleware()
      const next = vi.fn().mockResolvedValue({ id: '1' })
      const params = {
        model: 'Tag',
        action: 'upsert',
        args: {
          where: { name: 'news' },
          update: { color: '#f00' },
          create: { name: 'news', slug: 'news' },
        },
      }

      await siteContext.run({ siteId: 'blog' }, async () => {
        await middleware(params, next)
        expect(params.args.where).toEqual({ name: 'news', siteId: 'blog' })
        expect(params.args.create).toEqual({ name: 'news', slug: 'news', siteId: 'blog' })
      })
    })
  })
})
