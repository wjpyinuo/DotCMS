import { Hono } from 'hono'
import { authGuard, requirePermission } from '../middleware/auth'
import { getLoadedPlugins } from '../services/plugin-loader'

export const pluginRoutes = new Hono()
  .get('/', authGuard, requirePermission('plugin:manage'), async (c) => {
    // 合并文件系统插件 + 数据库插件
    const filePlugins = getLoadedPlugins().map(p => ({
      name: p.meta.name,
      slug: p.meta.slug,
      version: p.meta.version,
      hooks: p.meta.hooks || [],
      active: p.active,
      source: 'filesystem',
      error: p.error,
    }))
    return c.json({ code: 200, data: filePlugins })
  })
  .put('/:id/toggle', authGuard, requirePermission('plugin:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const plugin = await prisma.plugin.findUnique({ where: { id: c.req.param('id') } }).catch(() => null)
    if (!plugin) return c.json({ code: 404, message: '插件不存在' }, 404)
    await prisma.plugin.update({ where: { id: c.req.param('id') }, data: { isActive: !plugin.isActive } })
    return c.json({ code: 200, message: plugin.isActive ? '已禁用' : '已启用' })
  })
  .delete('/:id', authGuard, requirePermission('plugin:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.plugin.delete({ where: { id: c.req.param('id') } }).catch(() => {})
    return c.json({ code: 200, message: '已删除' })
  })
  // Webhooks
  .get('/webhooks', authGuard, requirePermission('plugin:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const hooks = await prisma.webhook.findMany({ orderBy: { createdAt: 'desc' } })
    return c.json({ code: 200, data: hooks })
  })
  .post('/webhooks', authGuard, requirePermission('plugin:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const body = await c.req.json()
    const hook = await prisma.webhook.create({ data: { ...body, events: JSON.stringify(body.events ?? []) } })
    return c.json({ code: 201, message: '创建成功', data: hook }, 201)
  })
  .put('/webhooks/:id', authGuard, requirePermission('plugin:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const body = await c.req.json()
    if (body.events) body.events = JSON.stringify(body.events)
    const hook = await prisma.webhook.update({ where: { id: c.req.param('id') }, data: body })
    return c.json({ code: 200, message: '更新成功', data: hook })
  })
  .delete('/webhooks/:id', authGuard, requirePermission('plugin:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.webhook.delete({ where: { id: c.req.param('id') } })
    return c.json({ code: 200, message: '已删除' })
  })
  .post('/webhooks/:id/test', authGuard, requirePermission('plugin:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const hook = await prisma.webhook.findUnique({ where: { id: c.req.param('id') } })
    if (!hook) return c.json({ code: 404, message: 'Webhook 不存在' }, 404)
    try {
      const res = await fetch(hook.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Webhook-Event': 'test' },
        body: JSON.stringify({ event: 'test', timestamp: new Date().toISOString() }),
        signal: AbortSignal.timeout(10000),
      })
      return c.json({ code: 200, message: `测试成功 (HTTP ${res.status})` })
    } catch (err: any) {
      return c.json({ code: 500, message: `测试失败: ${err.message}` }, 500)
    }
  })
