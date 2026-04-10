import { Hono } from 'hono'
import { authGuard, requirePermission } from '../middleware/auth'
import { configRepository } from '../repositories/config.repository'

export const configRoutes = new Hono()
  .get('/', authGuard, async (c) => {
    const configs = await configRepository.findAll()
    return c.json({ code: 200, data: configs })
  })

  .put('/', authGuard, requirePermission('config:manage'), async (c) => {
    const body = await c.req.json()
    const entries = Object.entries(body as Record<string, string>)
    await configRepository.upsertMany(entries.map(([key, value]) => ({ key, value: String(value) })))
    return c.json({ code: 200, message: '配置已更新' })
  })
