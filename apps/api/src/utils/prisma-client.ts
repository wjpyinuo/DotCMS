/**
 * Prisma 客户端工厂
 *
 * 生产环境直接导出真实实例，测试通过 setPrismaClient 注入 mock。
 * 不使用 Proxy，零运行时开销。
 *
 * 用法：
 *   // 生产代码
 *   import { prisma } from '../utils/prisma-client'
 *
 *   // 测试代码
 *   import { setPrismaClient, resetPrismaClient } from '../utils/prisma-client'
 *   setPrismaClient(mockPrisma)
 */
import { prisma as _prisma } from '@dotcms/db'

let _client: typeof _prisma = _prisma

/** 获取当前客户端实例（getter 零开销） */
export function getPrisma(): typeof _prisma {
  return _client
}

/** 测试时注入 mock */
export function setPrismaClient(client: typeof _prisma): void {
  _client = client
}

/** 重置为真实客户端 */
export function resetPrismaClient(): void {
  _client = _prisma
}

// 直接导出真实实例供生产使用
export { prisma } from '@dotcms/db'
