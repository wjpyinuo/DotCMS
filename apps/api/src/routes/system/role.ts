import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { ulidSchema } from '@dotcms/shared/schemas'
import { authGuard, requirePermission, invalidatePermCache } from '../../middleware/auth'
import { permissionRepository, roleRepository } from '../../repositories/role.repository'

export const roleRoutes = new Hono()
  .get('/permissions', authGuard, async (c) => {
    const permissions = await permissionRepository.findAll()
    const grouped: Record<string, Array<{ id: string; action: string; label: string }>> = {}
    for (const p of permissions) {
      if (!grouped[p.resource]) grouped[p.resource] = []
      grouped[p.resource].push({ id: p.id, action: p.action, label: p.label })
    }
    return c.json({ code: 200, data: grouped })
  })
  .get('/', authGuard, async (c) => {
    const roles = await roleRepository.findAllWithPermissions()
    const data = roles.map(r => ({
      ...r,
      userCount: r._count.users,
      permissions: r.rolePermissions.map(rp => `${rp.permission.resource}:${rp.permission.action}`),
      rolePermissions: undefined,
      _count: undefined,
    }))
    return c.json({ code: 200, data })
  })
  .post('/', authGuard, requirePermission('role:write'),
    zValidator('json', z.object({
      name: z.string().min(1), slug: z.string().min(1),
      permissionIds: z.array(ulidSchema).default([]),
    })),
    async (c) => {
      const role = await roleRepository.create(c.req.valid('json'))
      return c.json({ code: 201, message: '创建成功', data: role }, 201)
    }
  )
  .put('/:id', authGuard, requirePermission('role:write'), async (c) => {
    const id = c.req.param('id')
    const body = await c.req.json()
    const role = await roleRepository.findById(id)
    if (!role) return c.json({ code: 404, message: '角色不存在' }, 404)
    if (role.isSystem) return c.json({ code: 400, message: '系统角色不能修改权限' }, 400)
    if (body.name) await roleRepository.updateBasic(id, { name: body.name })
    if (Array.isArray(body.permissionIds)) await roleRepository.replacePermissions(id, body.permissionIds)
    invalidatePermCache(id)
    return c.json({ code: 200, message: '更新成功' })
  })
  .delete('/:id', authGuard, requirePermission('role:delete'), async (c) => {
    const role = await roleRepository.findById(c.req.param('id'))
    if (!role) return c.json({ code: 404, message: '角色不存在' }, 404)
    if (role.isSystem) return c.json({ code: 400, message: '系统角色不能删除' }, 400)
    const userCount = await roleRepository.countUsers(role.id)
    if (userCount > 0) return c.json({ code: 400, message: `该角色下有 ${userCount} 个用户，请先转移` }, 400)
    await roleRepository.delete(role.id)
    invalidatePermCache(role.id)
    return c.json({ code: 200, message: '删除成功' })
  })
