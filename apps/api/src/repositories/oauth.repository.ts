/**
 * OAuth Repository — 第三方登录数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class OAuthRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  // ---- OAuth 账号 ----

  async findAccountByProviderId(provider: string, providerId: string) {
    return this._prisma.oAuthAccount.findUnique({
      where: { provider_providerId: { provider, providerId } },
      include: { user: true },
    })
  }

  async findAccountByUserId(userId: string) {
    return this._prisma.oAuthAccount.findMany({
      where: { userId },
      select: { id: true, provider: true, providerId: true, createdAt: true },
    })
  }

  async createAccount(data: { provider: string; providerId: string; userId: string; providerData?: string }) {
    return this._prisma.oAuthAccount.create({ data })
  }

  async deleteAccountsByProvider(userId: string, provider: string) {
    return this._prisma.oAuthAccount.deleteMany({ where: { userId, provider } })
  }

  async countAccountsByUser(userId: string) {
    return this._prisma.oAuthAccount.count({ where: { userId } })
  }

  // ---- 用户 ----

  async findUserByEmail(email: string) {
    return this._prisma.user.findUnique({ where: { email } })
  }

  async findUserForUnbind(userId: string) {
    return this._prisma.user.findUnique({
      where: { id: userId },
      select: { password: true, oauthAccounts: { select: { id: true } } },
    })
  }

  async updateUser(userId: string, data: Record<string, unknown>) {
    return this._prisma.user.update({ where: { id: userId }, data })
  }

  async createUserWithOAuth(data: {
    username: string
    nickname: string
    email: string
    avatar: string
    roleId: string
    oauthProvider: string
    oauthProviderId: string
    oauthProviderData: string
  }) {
    return this._prisma.user.create({
      data: {
        username: data.username,
        password: '',
        nickname: data.nickname,
        email: data.email,
        avatar: data.avatar,
        roleId: data.roleId,
        oauthAccounts: {
          create: {
            provider: data.oauthProvider,
            providerId: data.oauthProviderId,
            providerData: data.oauthProviderData,
          },
        },
      },
    })
  }

  // ---- 角色 ----

  async findRoleBySlug(slug: string) {
    return this._prisma.role.findUnique({ where: { slug } })
  }

  async createRole(data: { name: string; slug: string }) {
    return this._prisma.role.create({ data })
  }
}

export const oauthRepository = new OAuthRepository()
