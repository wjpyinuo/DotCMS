/**
 * Customer Service Repository — 客服数据访问层
 */
import { prisma } from '@dotcms/db'

export class CustomerServiceRepository {
  // Session
  async createSession(data: { visitorName: string; visitorIp: string; userId?: string }) {
    return prisma.customerServiceSession.create({ data })
  }

  async findSessionById(id: string) {
    return prisma.customerServiceSession.findUnique({ where: { id } })
  }

  async closeSession(id: string) {
    return prisma.customerServiceSession.update({ where: { id }, data: { status: 2, closedAt: new Date() } })
  }

  async findSessions(where: Record<string, unknown>, skip: number, take: number) {
    return prisma.customerServiceSession.findMany({
      where, orderBy: { createdAt: 'desc' }, skip, take,
      include: { _count: { select: { messages: true } } },
    })
  }

  async countSessions(where: Record<string, unknown>) {
    return prisma.customerServiceSession.count({ where })
  }

  // Message
  async createMessage(data: { sessionId: string; sender: string; content: string; msgType: string }) {
    return prisma.customerServiceMessage.create({ data })
  }

  async findMessages(sessionId: string, take: number) {
    return prisma.customerServiceMessage.findMany({
      where: { sessionId }, orderBy: { createdAt: 'asc' }, take,
    })
  }
}

export const customerServiceRepository = new CustomerServiceRepository()
