/**
 * Role Repository — 角色权限数据访问层
 */
import { prisma } from '@dotcms/db'

export class PermissionRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}

  findAll() {
    return this._prisma.permission.findMany({ orderBy: [{ resource: 'asc' }, { action: 'asc' }] })
  }
}

export class RoleRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}

  findAllWithPermissions() {
    return this._prisma.role.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        rolePermissions: { include: { permission: { select: { id: true, resource: true, action: true, label: true } } } },
        _count: { select: { users: true } },
      },
    })
  }

  findById(id: string) {
    return this._prisma.role.findUnique({ where: { id } })
  }

  create(data: { name: string; slug: string; permissionIds: string[] }) {
    return this._prisma.role.create({
      data: {
        name: data.name,
        slug: data.slug,
        permissions: '[]',
        rolePermissions: { create: data.permissionIds.map(pid => ({ permissionId: pid })) },
      },
      include: { rolePermissions: { include: { permission: true } } },
    })
  }

  updateBasic(id: string, data: { name?: string }) {
    return this._prisma.role.update({ where: { id }, data })
  }

  replacePermissions(roleId: string, permissionIds: string[]) {
    return this._prisma.$transaction([
      this._prisma.rolePermission.deleteMany({ where: { roleId } }),
      ...(permissionIds.length > 0
        ? [this._prisma.rolePermission.createMany({ data: permissionIds.map(pid => ({ roleId, permissionId: pid })) })]
        : []),
    ])
  }

  countUsers(roleId: string) {
    return this._prisma.user.count({ where: { roleId } })
  }

  delete(id: string) {
    return this._prisma.role.delete({ where: { id } })
  }
}

export class OAuthAccountRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}

  findByUser(userId: string) {
    return this._prisma.oAuthAccount.findMany({
      where: { userId },
      select: { id: true, provider: true, providerId: true, createdAt: true },
    })
  }

  findByProviderAndId(provider: string, providerId: string) {
    return this._prisma.oAuthAccount.findUnique({
      where: { provider_providerId: { provider, providerId } },
      include: { user: true },
    })
  }

  create(data: { userId: string; provider: string; providerId: string; providerData: string }) {
    return this._prisma.oAuthAccount.create({ data })
  }

  deleteByProvider(userId: string, provider: string) {
    return this._prisma.oAuthAccount.deleteMany({ where: { userId, provider } })
  }

  countByUser(userId: string) {
    return this._prisma.oAuthAccount.count({ where: { userId } })
  }
}

// Backward compat
export const permissionRepository = new PermissionRepository()
export const roleRepository = new RoleRepository()
export const oauthAccountRepository = new OAuthAccountRepository()
