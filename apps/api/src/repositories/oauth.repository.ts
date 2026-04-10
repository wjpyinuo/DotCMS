/**
 * OAuth Repository — 第三方登录数据访问层
 */
import { prisma } from '@dotcms/db'

export class OAuthRepository {
  async findAccount(provider: string, providerAccountId: string) {
    return prisma.oAuthAccount.findUnique({
      where: { provider_providerAccountId: { provider, providerAccountId } },
    })
  }

  async findAccountByUserId(userId: string) {
    return prisma.oAuthAccount.findMany({ where: { userId } })
  }

  async createAccount(data: { provider: string; providerAccountId: string; userId: string; accessToken?: string; refreshToken?: string; expiresAt?: number }) {
    return prisma.oAuthAccount.create({ data })
  }

  async updateAccount(id: string, data: Record<string, unknown>) {
    return prisma.oAuthAccount.update({ where: { id }, data })
  }

  async deleteAccount(id: string) {
    return prisma.oAuthAccount.delete({ where: { id } })
  }

  async findUserByEmail(email: string) {
    return prisma.user.findUnique({ where: { email } })
  }

  async createUser(data: { username: string; password: string; nickname: string; email: string; roleId: string }) {
    return prisma.user.create({ data })
  }

  async findDefaultRole(slug: string) {
    return prisma.role.findUnique({ where: { slug } })
  }
}

export const oauthRepository = new OAuthRepository()
