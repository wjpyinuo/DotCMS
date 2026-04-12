/**
 * Lottery Repository — 抽奖数据访问层
 */
import { prisma } from '@dotcms/db'
import type { Prisma } from '@prisma/client'

export class LotteryActivityRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}

  findActive() {
    return this._prisma.lotteryActivity.findMany({
      where: { status: 1, startTime: { lte: new Date() }, endTime: { gte: new Date() } },
      include: { prizes: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } },
    })
  }

  findByIdWithPrizes(id: string) {
    return this._prisma.lotteryActivity.findFirst({
      where: { id },
      include: { prizes: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } },
    })
  }

  findByIdWithAllPrizes(id: string) {
    return this._prisma.lotteryActivity.findFirst({ where: { id }, include: { prizes: true } })
  }

  findAllAdmin() {
    return this._prisma.lotteryActivity.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { draws: true, prizes: true } } },
    })
  }

  create(data: Prisma.LotteryActivityCreateInput) {
    return this._prisma.lotteryActivity.create({ data })
  }

  update(id: string, data: Prisma.LotteryActivityUpdateInput) {
    return this._prisma.lotteryActivity.update({ where: { id }, data })
  }

  delete(id: string) {
    return this._prisma.lotteryActivity.delete({ where: { id } })
  }
}

export class LotteryPrizeRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}

  create(data: Prisma.LotteryPrizeCreateInput) {
    return this._prisma.lotteryPrize.create({ data })
  }

  update(id: string, data: Prisma.LotteryPrizeUpdateInput) {
    return this._prisma.lotteryPrize.update({ where: { id }, data })
  }

  incrementDrawn(id: string) {
    return this._prisma.lotteryPrize.update({ where: { id }, data: { drawn: { increment: 1 } } })
  }

  delete(id: string) {
    return this._prisma.lotteryPrize.delete({ where: { id } })
  }
}

export class LotteryDrawRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}

  create(data: Prisma.LotteryDrawCreateInput) {
    return this._prisma.lotteryDraw.create({ data })
  }

  findByUser(userId: string, limit = 50) {
    return this._prisma.lotteryDraw.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: limit })
  }
}

export class LotteryRecordRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}

  create(data: Prisma.LotteryRecordCreateInput) {
    return this._prisma.lotteryRecord.create({ data })
  }
}

// Backward compat — 默认 prisma 实例
export const lotteryActivityRepository = new LotteryActivityRepository()
export const lotteryPrizeRepository = new LotteryPrizeRepository()
export const lotteryDrawRepository = new LotteryDrawRepository()
export const lotteryRecordRepository = new LotteryRecordRepository()

export const lotteryRepository = lotteryActivityRepository
