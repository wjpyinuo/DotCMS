import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../middleware/auth'
import { AppError } from '../utils/errors'

export const customModelRoutes = new Hono()
  // 模型 CRUD
  .get('/models', authGuard, requirePermission('model:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const models = await prisma.contentModel.findMany({ include: { _count: { select: { entries: true, fields: true } } }, orderBy: { createdAt: 'desc' } })
    return c.json({ code: 200, data: models })
  })
  .post('/models', authGuard, requirePermission('model:manage'),
    zValidator('json', z.object({ name: z.string().min(1), slug: z.string().min(1), description: z.string().optional(), icon: z.string().optional() })),
    async (c) => {
      const { prisma } = await import('@dotcms/db')
      const model = await prisma.contentModel.create({ data: c.req.valid('json') })
      return c.json({ code: 201, message: '模型创建成功', data: model }, 201)
    }
  )
  .put('/models/:id', authGuard, requirePermission('model:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const model = await prisma.contentModel.update({ where: { id: c.req.param('id') }, data: await c.req.json() })
    return c.json({ code: 200, message: '更新成功', data: model })
  })
  .delete('/models/:id', authGuard, requirePermission('model:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.contentModel.delete({ where: { id: c.req.param('id') } })
    return c.json({ code: 200, message: '删除成功' })
  })
  // 字段管理
  .get('/models/:modelId/fields', authGuard, requirePermission('model:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const fields = await prisma.contentModelField.findMany({ where: { modelId: c.req.param('modelId') }, orderBy: { sortOrder: 'asc' } })
    return c.json({ code: 200, data: fields })
  })
  .post('/models/:modelId/fields', authGuard, requirePermission('model:manage'),
    zValidator('json', z.object({ name: z.string().min(1), label: z.string().min(1), type: z.string().default('text'), required: z.boolean().default(false), options: z.any().optional(), sortOrder: z.number().default(0) })),
    async (c) => {
      const { prisma } = await import('@dotcms/db')
      const body = c.req.valid('json')
      const field = await prisma.contentModelField.create({
        data: { ...body, modelId: c.req.param('modelId'), options: body.options ? JSON.stringify(body.options) : '{}' },
      })
      return c.json({ code: 201, message: '字段创建成功', data: field }, 201)
    }
  )
  .delete('/fields/:id', authGuard, requirePermission('model:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.contentModelField.delete({ where: { id: c.req.param('id') } })
    return c.json({ code: 200, message: '删除成功' })
  })
  // 数据条目
  .get('/models/:modelId/entries', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const page = Number(c.req.query('page') ?? 1)
    const modelId = c.req.param('modelId')
    const [items, total] = await Promise.all([
      prisma.contentEntry.findMany({ where: { modelId }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 20, take: 20 }),
      prisma.contentEntry.count({ where: { modelId } }),
    ])
    return c.json({ code: 200, data: { items, pagination: { page, pageSize: 20, total, totalPages: Math.ceil(total / 20) } } })
  })
  .post('/models/:modelId/entries', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const body = await c.req.json()
    const entry = await prisma.contentEntry.create({ data: { modelId: c.req.param('modelId'), data: JSON.stringify(body.data || body) } })
    return c.json({ code: 201, message: '创建成功', data: entry }, 201)
  })
  .put('/entries/:id', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const body = await c.req.json()
    const entry = await prisma.contentEntry.update({ where: { id: c.req.param('id') }, data: { data: JSON.stringify(body.data || body), updatedAt: new Date() } })
    return c.json({ code: 200, message: '更新成功', data: entry })
  })
  .delete('/entries/:id', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.contentEntry.delete({ where: { id: c.req.param('id') } })
    return c.json({ code: 200, message: '删除成功' })
  })
