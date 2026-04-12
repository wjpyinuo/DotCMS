/**
 * Vitest 全局 Setup — Mock 外部依赖
 */
import { vi } from 'vitest'

// Mock @dotcms/db — 不需要真实数据库连接
vi.mock('@dotcms/db', () => {
  const mockPrisma = {
    article: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    user: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), count: vi.fn(), delete: vi.fn() },
    category: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
      delete: vi.fn(),
    },
    tag: { findMany: vi.fn(), create: vi.fn(), delete: vi.fn() },
    page: { findMany: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    product: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), count: vi.fn() },
    comment: { findMany: vi.fn(), create: vi.fn(), count: vi.fn(), delete: vi.fn() },
    inquiry: { findMany: vi.fn(), create: vi.fn(), count: vi.fn() },
    form: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    formSubmission: { findMany: vi.fn(), create: vi.fn(), count: vi.fn() },
    media: { findMany: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn(), count: vi.fn() },
    config: { findFirst: vi.fn(), findMany: vi.fn(), upsert: vi.fn() },
    operationLog: { findMany: vi.fn(), create: vi.fn(), count: vi.fn() },
    navigation: { findMany: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    lotteryActivity: { findMany: vi.fn(), create: vi.fn() },
    lotteryDraw: { create: vi.fn() },
    link: { findMany: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    seoRedirect: { findMany: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    systemConfig: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    role: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    rolePermission: { findMany: vi.fn(), create: vi.fn(), deleteMany: vi.fn() },
    permission: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
    tenant: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
    $use: vi.fn(),
    $queryRaw: vi.fn(),
    $disconnect: vi.fn(),
    $extends: vi.fn().mockReturnThis(),
  }

  return {
    PrismaClient: vi.fn(() => mockPrisma),
    prisma: mockPrisma,
    getPoolMetrics: vi.fn().mockResolvedValue({ active: 0, idle: 10, waiting: 0, total: 10 }),
    isPoolHealthy: vi.fn().mockResolvedValue(true),
  }
})

// Mock @prisma/client for type imports
vi.mock('@prisma/client', () => ({
  PrismaClient: vi.fn(),
  Prisma: {},
}))

// Mock graphql（未安装的可选依赖）
vi.mock('graphql', () => ({
  GraphQLSchema: vi.fn(),
  GraphQLObjectType: vi.fn(),
  GraphQLString: vi.fn(),
  GraphQLInt: vi.fn(),
  GraphQLFloat: vi.fn(),
  GraphQLBoolean: vi.fn(),
  GraphQLList: vi.fn((t: any) => t),
  GraphQLNonNull: vi.fn((t: any) => t),
  GraphQLID: vi.fn(),
  buildSchema: vi.fn(),
  graphql: vi.fn(),
}))
