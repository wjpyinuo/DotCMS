import { DEFAULT_PAGE_SIZE } from '../../config/constants'
import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../../middleware/auth'
import { contentModelRepository, contentModelFieldRepository, contentEntryRepository } from '../../repositories/custom-model.repository'

export const customModelRoutes = new Hono()
  .get('/models', authGuard, requirePermission('model:manage'), async (c) => {
    const models = await contentModelRepository.findAllWithCounts()
    return c.json({ code: 200, data: { items: models, total: models.length } })
  })
  .post('/models', authGuard, requirePermission('model:manage'),
    zValidator('json', z.object({ name: z.string().min(1), slug: z.string().min(1), description: z.string().optional(), icon: z.string().optional() })),
    async (c) => {
      const model = await contentModelRepository.create(c.req.valid('json'))
      return c.json({ code: 201, message: '模型创建成功', data: model }, 201)
    }
  )
  .put('/models/:id', authGuard, requirePermission('model:manage'), async (c) => {
    const model = await contentModelRepository.update(c.req.param('id'), await c.req.json())
    return c.json({ code: 200, message: '更新成功', data: model })
  })
  .delete('/models/:id', authGuard, requirePermission('model:manage'), async (c) => {
    await contentModelRepository.delete(c.req.param('id'))
    return c.json({ code: 200, message: '删除成功' })
  })
  .get('/models/:modelId/fields', authGuard, requirePermission('model:manage'), async (c) => {
    const fields = await contentModelFieldRepository.findByModel(c.req.param('modelId'))
    return c.json({ code: 200, data: fields })
  })
  .post('/models/:modelId/fields', authGuard, requirePermission('model:manage'),
    zValidator('json', z.object({ name: z.string().min(1), label: z.string().min(1), type: z.string().default('text'), required: z.boolean().default(false), options: z.any().optional(), sortOrder: z.number().default(0) })),
    async (c) => {
      const body = c.req.valid('json')
      const field = await contentModelFieldRepository.create({
        ...body, modelId: c.req.param('modelId'), options: body.options ? JSON.stringify(body.options) : '{}',
      })
      return c.json({ code: 201, message: '字段创建成功', data: field }, 201)
    }
  )
  .delete('/fields/:id', authGuard, requirePermission('model:manage'), async (c) => {
    await contentModelFieldRepository.delete(c.req.param('id'))
    return c.json({ code: 200, message: '删除成功' })
  })
  .put('/models/:modelId/fields', authGuard, requirePermission('model:manage'),
    zValidator('json', z.object({
      fields: z.array(z.object({
        label: z.string().min(1), name: z.string().min(1), type: z.string().default('text'),
        required: z.boolean().default(false), sortOrder: z.number().default(0),
      })),
    })),
    async (c) => {
      const modelId = c.req.param('modelId')
      const { fields } = c.req.valid('json')
      await contentModelFieldRepository.deleteByModel(modelId)
      if (fields.length > 0) {
        await contentModelFieldRepository.createMany(
          fields.map((f, i) => ({ modelId, label: f.label, name: f.name, type: f.type, required: f.required, sortOrder: i })),
        )
      }
      return c.json({ code: 200, message: `已保存 ${fields.length} 个字段` })
    }
  )
  .get('/models/:modelId/entries', authGuard, async (c) => {
    const page = Number(c.req.query('page') ?? 1)
    const result = await contentEntryRepository.findPaginated(c.req.param('modelId'), page)
    return c.json({ code: 200, data: { items: result.items, pagination: { page, pageSize: DEFAULT_PAGE_SIZE, total: result.total, totalPages: result.totalPages } } })
  })
  .post('/models/:modelId/entries', authGuard, async (c) => {
    const body = await c.req.json()
    const entry = await contentEntryRepository.create({ modelId: c.req.param('modelId'), data: JSON.stringify(body.data || body) })
    return c.json({ code: 201, message: '创建成功', data: entry }, 201)
  })
  .put('/entries/:id', authGuard, async (c) => {
    const body = await c.req.json()
    const entry = await contentEntryRepository.update(c.req.param('id'), { data: JSON.stringify(body.data || body) })
    return c.json({ code: 200, message: '更新成功', data: entry })
  })
  .delete('/entries/:id', authGuard, async (c) => {
    await contentEntryRepository.delete(c.req.param('id'))
    return c.json({ code: 200, message: '删除成功' })
  })
