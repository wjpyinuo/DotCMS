/**
 * Lottery Repository — 抽奖数据访问层
 */
import { prisma } from '@dotcms/db'
import type { Prisma } from '@prisma/client'

export const lotteryActivityRepository = {
  findActive() {
    return prisma.lotteryActivity.findMany({
      where: { status: 1, startTime: { lte: new Date() }, endTime: { gte: new Date() } },
      include: { prizes: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } },
    })
  },

  findByIdWithPrizes(id: string) {
    return prisma.lotteryActivity.findUnique({
      where: { id },
      include: { prizes: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } },
    })
  },

  findByIdWithAllPrizes(id: string) {
    return prisma.lotteryActivity.findUnique({ where: { id }, include: { prizes: true } })
  },

  findAllAdmin() {
    return prisma.lotteryActivity.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { draws: true, prizes: true } } },
    })
  },

  create(data: Prisma.LotteryActivityCreateInput) {
    return prisma.lotteryActivity.create({ data })
  },

  update(id: string, data: Prisma.LotteryActivityUpdateInput) {
    return prisma.lotteryActivity.update({ where: { id }, data })
  },

  delete(id: string) {
    return prisma.lotteryActivity.delete({ where: { id } })
  },
}

export const lotteryPrizeRepository = {
  create(data: Prisma.LotteryPrizeCreateInput) {
    return prisma.lotteryPrize.create({ data })
  },

  update(id: string, data: Prisma.LotteryPrizeUpdateInput) {
    return prisma.lotteryPrize.update({ where: { id }, data })
  },

  incrementDrawn(id: string) {
    return prisma.lotteryPrize.update({ where: { id }, data: { drawn: { increment: 1 } } })
  },

  delete(id: string) {
    return prisma.lotteryPrize.delete({ where: { id } })
  },
}

export const lotteryDrawRepository = {
  create(data: Prisma.LotteryDrawCreateInput) {
    return prisma.lotteryDraw.create({ data })
  },

  findByUser(userId: string, limit = 50) {
    return prisma.lotteryDraw.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: limit })
  },
}

export const lotteryRecordRepository = {
  create(data: Prisma.LotteryRecordCreateInput) {
    return prisma.lotteryRecord.create({ data })
  },
}
