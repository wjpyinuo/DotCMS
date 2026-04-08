/**
 * 操作日志中间件 — 记录 + 查询
 */
import type { Context, Next } from 'hono'

/**
 * 记录操作日志（在路由中手动调用）
 */
export async function logOperation(userId: string, module: string, action: string, detail: string, ip: string) {
  try {
    const { prisma } = await import('@dotcms/db')
    await prisma.operationLog.create({ data: { userId, module, action, detail, ip } })
  } catch { /* 静默 */ }
}

/**
 * 查询操作日志端点
 */
export async function getLogs(c: Context) {
  const { prisma } = await import('@dotcms/db')
  const page = Number(c.req.query('page') ?? 1)
  const pageSize = 20
  const module = c.req.query('module')
  const userId = c.req.query('userId')
  const where: any = {}
  if (module) where.module = module
  if (userId) where.userId = userId

  const [items, total] = await Promise.all([
    prisma.operationLog.findMany({
      where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize,
    }),
    prisma.operationLog.count({ where }),
  ])
  return c.json({ code: 0, message: '查询成功', data: { list: items, pagination: { total, page, pageSize, totalPages: Math.ceil(total / pageSize) } } })
}
