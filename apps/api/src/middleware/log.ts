/**
 * 操作日志中间件 — 记录 + 查询
 */
import type { Context } from 'hono'
import { prisma } from '@dotcms/db'

/**
 * 记录操作日志（在路由中手动调用）
 */
export async function logOperation(userId: string, module: string, action: string, detail: string, ip: string) {
  try {
    await prisma.operationLog.create({ data: { userId, module, action, detail, ip } })
  } catch { /* 静默 */ }
}

/**
 * 查询操作日志端点
 */
export async function getLogs(c: Context) {
  const page = Number(c.req.query('page') ?? 1)
  const pageSize = Number(c.req.query('pageSize') ?? 20)
  const module = c.req.query('module')
  const userId = c.req.query('userId')

  const where: Record<string, unknown> = {}
  if (module) where.module = module
  if (userId) where.userId = userId

  const [items, total] = await Promise.all([
    prisma.operationLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.operationLog.count({ where }),
  ])

  return c.json({
    code: 200,
    message: '查询成功',
    data: {
      items,
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    },
  })
}
