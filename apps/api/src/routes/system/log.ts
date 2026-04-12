import { Hono } from 'hono'
import { authGuard, requirePermission } from '../../middleware/auth'
import { getLogs } from '../../middleware/log'

export const logRoutes = new Hono()
  .get('/', authGuard, requirePermission('log:view'), getLogs)
