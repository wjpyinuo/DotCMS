/**
 * Customer Service Repository — 客服数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class CustomerServiceRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  // Session
  async createSession(data: { visitorName: string; visitorIp: string; userId?: string }) {
    return this._prisma.customerServiceSession.create({ data })
  }

  async findSessionById(id: string) {
    return this._prisma.customerServiceSession.findUnique({ where: { id } })
  }

  async closeSession(id: string) {
    return this._prisma.customerServiceSession.update({ where: { id }, data: { status: 2, closedAt: new Date() } })
  }

  async findSessions(where: Record<string, unknown>, skip: number, take: number) {
    return this._prisma.customerServiceSession.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: { _count: { select: { messages: true } } },
    })
  }

  async countSessions(where: Record<string, unknown>) {
    return this._prisma.customerServiceSession.count({ where })
  }

  // Message
  async createMessage(data: { sessionId: string; sender: string; content: string; msgType: string }) {
    return this._prisma.customerServiceMessage.create({ data })
  }

  async findMessages(sessionId: string, take: number) {
    return this._prisma.customerServiceMessage.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'asc' },
      take,
    })
  }
}

export const customerServiceRepository = new CustomerServiceRepository()
