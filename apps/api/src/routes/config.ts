import { Hono } from 'hono'
import { authGuard, requirePermission } from '../middleware/auth'

export const configRoutes = new Hono()
  .get('/', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const configs = await prisma.systemConfig.findMany({ orderBy: { group: 'asc' } })
    return c.json({ code: 200, data: configs })
  })

  .put('/', authGuard, requirePermission('config:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const body = await c.req.json()

    const entries = Object.entries(body as Record<string, string>)
    await Promise.all(
      entries.map(([key, value]) =>
        prisma.systemConfig.upsert({
          where: { key },
          update: { value: String(value), updatedAt: new Date() },
          create: { key, value: String(value), group: key.split('.')[0] || 'general' },
        }),
      ),
    )

    return c.json({ code: 200, message: '配置已更新' })
  })
