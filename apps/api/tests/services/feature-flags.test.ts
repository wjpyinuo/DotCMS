/**
 * Feature Flags 测试 — 运行时灰度发布
 *
 * 覆盖：百分比灰度、用户/租户定向、时间窗口、缓存、API 路由
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock @dotcms/db — inline factory（vi.mock 会被提升）
vi.mock('@dotcms/db', () => {
  return {
    PrismaClient: vi.fn(),
    prisma: {
      systemConfig: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn(),
        update: vi.fn(),
        deleteMany: vi.fn(),
      },
    },
  }
})

vi.mock('../../src/utils/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }))
vi.mock('../../src/middleware/auth', () => ({
  authGuard: vi.fn(() => async (_c: any, next: any) => next()),
  requirePermission: vi.fn(() => async (_c: any, next: any) => next()),
}))

import { isEnabled, getFlagsForContext, invalidateFlagCache } from '../../src/services/feature-flags'
import { prisma } from '@dotcms/db'

const mockSystemConfig = prisma.systemConfig as any

describe('FeatureFlags', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    invalidateFlagCache()
    mockSystemConfig.findMany.mockResolvedValue([])
  })

  describe('isEnabled()', () => {
    it('未注册的 flag 应返回 false', async () => {
      const result = await isEnabled('nonexistent', { userId: 'u1' })
      expect(result).toBe(false)
    })

    it('enabled=false 的 flag 应返回 false', async () => {
      mockSystemConfig.findMany.mockResolvedValue([
        { value: JSON.stringify({ name: 'darkMode', enabled: false, percentage: 100 }) },
      ])
      const result = await isEnabled('darkMode', { userId: 'u1' })
      expect(result).toBe(false)
    })

    it('enabled=true, percentage=100 应全部开启', async () => {
      mockSystemConfig.findMany.mockResolvedValue([
        { value: JSON.stringify({ name: 'featureA', enabled: true, percentage: 100 }) },
      ])
      const result = await isEnabled('featureA', { userId: 'u1' })
      expect(result).toBe(true)
    })

    it('enabled=true, percentage=0 应全部关闭', async () => {
      mockSystemConfig.findMany.mockResolvedValue([
        { value: JSON.stringify({ name: 'featureB', enabled: true, percentage: 0 }) },
      ])
      const result = await isEnabled('featureB', { userId: 'u1' })
      expect(result).toBe(false)
    })

    it('disabledUsers 应强制关闭', async () => {
      mockSystemConfig.findMany.mockResolvedValue([
        {
          value: JSON.stringify({
            name: 'featureC',
            enabled: true,
            percentage: 100,
            disabledUsers: ['u1'],
            enabledUsers: [],
            disabledTenants: [],
            enabledTenants: [],
          }),
        },
      ])
      const result = await isEnabled('featureC', { userId: 'u1' })
      expect(result).toBe(false)
    })

    it('enabledUsers 应强制开启', async () => {
      mockSystemConfig.findMany.mockResolvedValue([
        {
          value: JSON.stringify({
            name: 'featureD',
            enabled: true,
            percentage: 0,
            enabledUsers: ['u1'],
            disabledUsers: [],
            disabledTenants: [],
            enabledTenants: [],
          }),
        },
      ])
      const result = await isEnabled('featureD', { userId: 'u1' })
      expect(result).toBe(true)
    })

    it('disabledTenants 应强制关闭', async () => {
      mockSystemConfig.findMany.mockResolvedValue([
        {
          value: JSON.stringify({
            name: 'featureE',
            enabled: true,
            percentage: 100,
            disabledTenants: ['tenantA'],
            enabledTenants: [],
            enabledUsers: [],
            disabledUsers: [],
          }),
        },
      ])
      const result = await isEnabled('featureE', { tenantId: 'tenantA' })
      expect(result).toBe(false)
    })

    it('enabledTenants 应强制开启', async () => {
      mockSystemConfig.findMany.mockResolvedValue([
        {
          value: JSON.stringify({
            name: 'featureF',
            enabled: true,
            percentage: 0,
            enabledTenants: ['tenantB'],
            disabledTenants: [],
            enabledUsers: [],
            disabledUsers: [],
          }),
        },
      ])
      const result = await isEnabled('featureF', { tenantId: 'tenantB' })
      expect(result).toBe(true)
    })

    it('时间窗口外应返回 false', async () => {
      mockSystemConfig.findMany.mockResolvedValue([
        {
          value: JSON.stringify({
            name: 'featureG',
            enabled: true,
            percentage: 100,
            startsAt: '2099-01-01T00:00:00Z',
            endsAt: '2099-12-31T23:59:59Z',
          }),
        },
      ])
      const result = await isEnabled('featureG', { userId: 'u1' })
      expect(result).toBe(false) // 2026 < 2099
    })

    it('时间窗口内应返回 true', async () => {
      mockSystemConfig.findMany.mockResolvedValue([
        {
          value: JSON.stringify({
            name: 'featureH',
            enabled: true,
            percentage: 100,
            startsAt: '2020-01-01T00:00:00Z',
            endsAt: '2099-12-31T23:59:59Z',
          }),
        },
      ])
      const result = await isEnabled('featureH', { userId: 'u1' })
      expect(result).toBe(true)
    })

    it('同一用户应始终得到一致的灰度结果', async () => {
      mockSystemConfig.findMany.mockResolvedValue([
        { value: JSON.stringify({ name: 'consistent', enabled: true, percentage: 50 }) },
      ])
      const r1 = await isEnabled('consistent', { userId: 'user-abc' })
      const r2 = await isEnabled('consistent', { userId: 'user-abc' })
      const r3 = await isEnabled('consistent', { userId: 'user-abc' })
      expect(r1).toBe(r2)
      expect(r2).toBe(r3)
    })
  })

  describe('getFlagsForContext()', () => {
    it('应返回所有 flag 的布尔值', async () => {
      mockSystemConfig.findMany.mockResolvedValue([
        { value: JSON.stringify({ name: 'a', enabled: true, percentage: 100 }) },
        { value: JSON.stringify({ name: 'b', enabled: false, percentage: 0 }) },
      ])
      const result = await getFlagsForContext({ userId: 'u1' })
      expect(result).toEqual({ a: true, b: false })
    })
  })

  describe('invalidateFlagCache()', () => {
    it('应清除缓存，下次查询重新加载', async () => {
      mockSystemConfig.findMany.mockResolvedValue([
        { value: JSON.stringify({ name: 'cached', enabled: true, percentage: 100 }) },
      ])
      await isEnabled('cached', { userId: 'u1' })
      expect(mockSystemConfig.findMany).toHaveBeenCalledTimes(1)

      invalidateFlagCache()

      mockSystemConfig.findMany.mockResolvedValue([
        { value: JSON.stringify({ name: 'cached', enabled: false, percentage: 0 }) },
      ])
      const result = await isEnabled('cached', { userId: 'u1' })
      expect(result).toBe(false)
      expect(mockSystemConfig.findMany).toHaveBeenCalledTimes(2)
    })
  })
})
