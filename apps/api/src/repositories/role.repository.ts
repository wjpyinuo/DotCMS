/**
 * Role Repository — 角色权限数据访问层
 */
import { prisma } from '@dotcms/db'

export const permissionRepository = {
  findAll() {
    return prisma.permission.findMany({ orderBy: [{ resource: 'asc' }, { action: 'asc' }] })
  },
}

export const roleRepository = {
  findAllWithPermissions() {
    return prisma.role.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        rolePermissions: { include: { permission: { select: { id: true, resource: true, action: true, label: true } } } },
        _count: { select: { users: true } },
      },
    })
  },

  findById(id: string) {
    return prisma.role.findUnique({ where: { id } })
  },

  create(data: { name: string; slug: string; permissionIds: string[] }) {
    return prisma.role.create({
      data: {
        name: data.name,
        slug: data.slug,
        permissions: '[]',
        rolePermissions: { create: data.permissionIds.map(pid => ({ permissionId: pid })) },
      },
      include: { rolePermissions: { include: { permission: true } } },
    })
  },

  updateBasic(id: string, data: { name?: string }) {
    return prisma.role.update({ where: { id }, data })
  },

  replacePermissions(roleId: string, permissionIds: string[]) {
    return prisma.$transaction([
      prisma.rolePermission.deleteMany({ where: { roleId } }),
      ...(permissionIds.length > 0
        ? [prisma.rolePermission.createMany({ data: permissionIds.map(pid => ({ roleId, permissionId: pid })) })]
        : []),
    ])
  },

  countUsers(roleId: string) {
    return prisma.user.count({ where: { roleId } })
  },

  delete(id: string) {
    return prisma.role.delete({ where: { id } })
  },
}

export const oauthAccountRepository = {
  findByUser(userId: string) {
    return prisma.oAuthAccount.findMany({
      where: { userId },
      select: { id: true, provider: true, providerId: true, createdAt: true },
    })
  },

  findByProviderAndId(provider: string, providerId: string) {
    return prisma.oAuthAccount.findUnique({
      where: { provider_providerId: { provider, providerId } },
      include: { user: true },
    })
  },

  create(data: { userId: string; provider: string; providerId: string; providerData: string }) {
    return prisma.oAuthAccount.create({ data })
  },

  deleteByProvider(userId: string, provider: string) {
    return prisma.oAuthAccount.deleteMany({ where: { userId, provider } })
  },

  countByUser(userId: string) {
    return prisma.oAuthAccount.count({ where: { userId } })
  },
}
