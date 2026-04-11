/**
 * User Repository — 用户数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class UserRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async findById(id: string) {
    return this._prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        nickname: true,
        email: true,
        phone: true,
        avatar: true,
        roleId: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    })
  }

  async findByIdForAuth(id: string) {
    return this._prisma.user.findUnique({
      where: { id },
      select: { id: true, username: true, roleId: true, status: true },
    })
  }

  async findByUsername(username: string) {
    return this._prisma.user.findUnique({ where: { username } })
  }

  async findByUsernameOrEmail(username: string, email?: string) {
    return this._prisma.user.findFirst({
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
    return this._prisma.user.create({ data })
  }

  async findRoleBySlug(slug: string) {
    return this._prisma.role.findUnique({ where: { slug } })
  }

  async createRole(data: { name: string; slug: string; permissions: string }) {
    return this._prisma.role.create({ data })
  }

  async findAllForExport() {
    return this._prisma.user.findMany({
      select: { id: true, username: true, nickname: true, email: true, phone: true, status: true, createdAt: true },
    })
  }
}

export const userRepository = new UserRepository()
