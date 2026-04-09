import { prisma } from '@dotcms/db'
import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission, invalidatePermCache } from '../middleware/auth'

export const roleRoutes = new Hono()
  // 获取所有可用权限（S4: 从 Permission 表查询）
  .get('/permissions', authGuard, async (c) => {
    const permissions = await prisma.permission.findMany({
      orderBy: [{ resource: 'asc' }, { action: 'asc' }],
    })
    // 按 resource 分组
    const grouped: Record<string, Array<{ id: string; action: string; label: string }>> = {}
    for (const p of permissions) {
      if (!grouped[p.resource]) grouped[p.resource] = []
      grouped[p.resource].push({ id: p.id, action: p.action, label: p.label })
    }
    return c.json({ code: 200, data: grouped })
  })

  // 获取角色列表（含权限明细）
  .get('/', authGuard, async (c) => {
    const roles = await prisma.role.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        rolePermissions: {
          include: { permission: { select: { id: true, resource: true, action: true, label: true } } },
        },
        _count: { select: { users: true } },
      },
    })
    const data = roles.map(r => ({
      ...r,
      userCount: r._count.users,
      permissions: r.rolePermissions.map(rp => `${rp.permission.resource}:${rp.permission.action}`),
      rolePermissions: undefined,
      _count: undefined,
    }))
    return c.json({ code: 200, data })
  })

  // 创建角色
  .post('/', authGuard, requirePermission('role:write'),
    zValidator('json', z.object({
      name: z.string().min(1),
      slug: z.string().min(1),
      permissionIds: z.array(z.string().uuid()).default([]),  // S4: 使用 Permission ID 数组
    })),
    async (c) => {
      const body = c.req.valid('json')
      const role = await prisma.role.create({
        data: {
          name: body.name,
          slug: body.slug,
          permissions: '[]', // 兼容字段
          rolePermissions: {
            create: body.permissionIds.map(pid => ({ permissionId: pid })),
          },
        },
        include: { rolePermissions: { include: { permission: true } } },
      })
      return c.json({ code: 201, message: '创建成功', data: role }, 201)
    }
  )

  // 更新角色
  .put('/:id', authGuard, requirePermission('role:write'), async (c) => {
    const id = c.req.param('id')
    const body = await c.req.json()

    const role = await prisma.role.findUnique({ where: { id } })
    if (!role) return c.json({ code: 404, message: '角色不存在' }, 404)
    if (role.isSystem) return c.json({ code: 400, message: '系统角色不能修改权限' }, 400)

    // 更新基本信息
    const updateData: Record<string, unknown> = {}
    if (body.name) updateData.name = body.name

    // S4: 同步权限到 RolePermission 表
    if (Array.isArray(body.permissionIds)) {
      await prisma.rolePermission.deleteMany({ where: { roleId: id } })
      if (body.permissionIds.length > 0) {
        await prisma.rolePermission.createMany({
          data: body.permissionIds.map((pid: string) => ({ roleId: id, permissionId: pid })),
        })
      }
      // 同步到 JSON 字段（兼容）
      const perms = await prisma.permission.findMany({
        where: { id: { in: body.permissionIds } },
      })
      updateData.permissions = JSON.stringify(perms.map(p => `${p.resource}:${p.action}`))
    }

    if (Object.keys(updateData).length > 0) {
      await prisma.role.update({ where: { id }, data: updateData })
    }

    // 清除权限缓存
    invalidatePermCache(id)

    return c.json({ code: 200, message: '更新成功' })
  })

  // 删除角色
  .delete('/:id', authGuard, requirePermission('role:delete'), async (c) => {
    const role = await prisma.role.findUnique({ where: { id: c.req.param('id') } })
    if (!role) return c.json({ code: 404, message: '角色不存在' }, 404)
    if (role?.isSystem) return c.json({ code: 400, message: '系统角色不能删除' }, 400)

    // 检查是否有关联用户
    const userCount = await prisma.user.count({ where: { roleId: role.id } })
    if (userCount > 0) return c.json({ code: 400, message: `该角色下有 ${userCount} 个用户，请先转移` }, 400)

    await prisma.role.delete({ where: { id: role.id } })
    invalidatePermCache(role.id)
    return c.json({ code: 200, message: '删除成功' })
  })
