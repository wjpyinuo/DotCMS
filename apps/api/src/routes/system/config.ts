import { Hono } from 'hono'
import { authGuard, requirePermission } from '../middleware/auth'
import { getService } from '../../container-setup'
const configService = getService<any>('configService')

export const configRoutes = new Hono()
  .get('/', authGuard, async (c) => {
    const configs = await configService.getAll()
    return c.json({ code: 200, data: configs })
  })

  .put('/', authGuard, requirePermission('config:manage'), async (c) => {
    const body = await c.req.json()
    await configService.upsert(body as Record<string, string>)
    return c.json({ code: 200, message: '配置已更新' })
  })
