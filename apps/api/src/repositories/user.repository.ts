/**
 * User Repository — 用户数据访问层
 */
import { prisma } from '@dotcms/db'

export class UserRepository {
  async findById(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: {
        id: true, username: true, nickname: true, email: true,
        phone: true, avatar: true, roleId: true, status: true,
        createdAt: true, updatedAt: true,
      },
    })
  }

  async findByIdForAuth(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: { id: true, username: true, roleId: true, status: true },
    })
  }

  async findByUsername(username: string) {
    return prisma.user.findUnique({ where: { username } })
  }

  async findByUsernameOrEmail(username: string, email?: string) {
    return prisma.user.findFirst({
      where: { OR: [{ username }, ...(email ? [{ email }] : [])] },
    })
  }

  async create(data: {
    username: string
    password: string
    nickname: string
    email: string
    phone: string
    roleId: string
  }) {
    return prisma.user.create({ data })
  }

  async findRoleBySlug(slug: string) {
    return prisma.role.findUnique({ where: { slug } })
  }

  async createRole(data: { name: string; slug: string; permissions: string }) {
    return prisma.role.create({ data })
  }

  async findAllForExport() {
    return prisma.user.findMany({
      select: { id: true, username: true, nickname: true, email: true, phone: true, status: true, createdAt: true },
    })
  }
}

export const userRepository = new UserRepository()
