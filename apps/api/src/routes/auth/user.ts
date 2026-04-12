import { DEFAULT_PAGE_SIZE } from '../../config/constants'
import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission, revokeAllUserTokens } from '../../middleware/auth'
import { AppError } from '../../utils/errors'
import { sanitizeText } from '../../utils/sanitize'
import { passwordSchema, ulidSchema } from '@dotcms/shared/schemas'
import bcrypt from 'bcrypt'
import { userRepository } from '../../repositories/user.repository'

const createUserSchema = z.object({
  username: z.string().min(3).max(50).regex(/^[a-zA-Z0-9_]+$/),
  password: passwordSchema,
  nickname: z.string().min(1).max(50),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().max(20).optional().or(z.literal('')),
  roleId: ulidSchema,
})

const updateUserSchema = z.object({
  nickname: z.string().min(1).max(50).optional(),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().max(20).optional().or(z.literal('')),
  avatar: z.string().max(500).optional().or(z.literal('')),
  password: passwordSchema.optional(),
  roleId: ulidSchema.optional(),
  status: z.number().int().min(0).max(1).optional(),
})

export const userRoutes = new Hono()
  .get('/', authGuard, requirePermission('user:read'), async (c) => {
    const page = Number(c.req.query('page') ?? 1)
    const keyword = c.req.query('keyword')
    const items = await userRepository.findMany({ keyword, page, pageSize: DEFAULT_PAGE_SIZE })
    const total = await userRepository.count(keyword ? { OR: [{ username: { contains: keyword } }, { nickname: { contains: keyword } }] } : {})
    return c.json({ code: 200, data: { items, pagination: { page, pageSize: DEFAULT_PAGE_SIZE, total, totalPages: Math.ceil(total / DEFAULT_PAGE_SIZE) } } })
  })

  .post('/', authGuard, requirePermission('user:create'), zValidator('json', createUserSchema), async (c) => {
    const body = c.req.valid('json')

    const exists = await userRepository.findByUsernameOrEmail(body.username, body.email)
    if (exists) throw AppError.conflict('用户名或邮箱已存在')

    const hashed = await bcrypt.hash(body.password, 12)
    const user = await userRepository.create({
      username: body.username,
      password: hashed,
      nickname: sanitizeText(body.nickname),
      email: body.email ?? '',
      phone: body.phone ?? '',
      roleId: body.roleId,
    })
    return c.json({ code: 201, message: '创建成功', data: user }, 201)
  })

  .put('/:id', authGuard, requirePermission('user:update'), zValidator('json', updateUserSchema), async (c) => {
    const id = c.req.param('id')
    const body = c.req.valid('json')

    const existing = await userRepository.findById(id)
    if (!existing) throw AppError.notFound('用户不存在')

    const updateData: Record<string, unknown> = {}
    if (body.nickname !== undefined) updateData.nickname = sanitizeText(body.nickname)
    if (body.email !== undefined) updateData.email = body.email
    if (body.phone !== undefined) updateData.phone = body.phone
    if (body.avatar !== undefined) updateData.avatar = body.avatar
    if (body.roleId !== undefined) updateData.roleId = body.roleId
    if (body.status !== undefined) updateData.status = body.status
    if (body.password) updateData.password = await bcrypt.hash(body.password, 12)

    const user = await userRepository.update(id, updateData)

    if (body.password || body.status === 0) {
      await revokeAllUserTokens(id)
    }

    return c.json({ code: 200, message: '更新成功', data: user })
  })

  .delete('/:id', authGuard, requirePermission('user:delete'), async (c) => {
    const id = c.req.param('id')
    const existing = await userRepository.findById(id)
    if (!existing) throw AppError.notFound('用户不存在')

    await userRepository.delete(id)
    return c.json({ code: 200, message: '删除成功' })
  })
