/**
 * 可 Mock 的 Prisma 客户端代理
 *
 * 非 domain service 直接 import 此模块获取 prisma 实例，
 * 测试时可通过 setPrismaClient() 注入 mock。
 *
 * 用法：
 *   // 生产代码
 *   import { prisma } from '../utils/prisma-client'
 *
 *   // 测试代码
 *   import { setPrismaClient } from '../utils/prisma-client'
 *   setPrismaClient(mockPrisma)
 */
import { prisma as _prisma } from '@dotcms/db'

let _client: typeof _prisma = _prisma

/**
 * 获取当前 prisma 客户端（生产环境返回真实实例，测试可替换）
 */
export const prisma = new Proxy({} as typeof _prisma, {
  get(_target, prop) {
    return (_client as any)[prop]
  },
})

/**
 * 测试时注入 mock prisma 客户端
 */
export function setPrismaClient(client: typeof _prisma): void {
  _client = client
}

/**
 * 重置为真实 prisma 客户端（测试 teardown 用）
 */
export function resetPrismaClient(): void {
  _client = _prisma
}
