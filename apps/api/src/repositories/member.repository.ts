/**
 * Member Repository — 会员相关数据访问层
 * 封藏 Favorite / Message / PointLog 的数据库操作
 */
import { prisma } from '@dotcms/db'
import type { PaginationParams, PaginatedResult } from './base.repository'

// ==================== Favorite ====================

export const favoriteRepository = {
  count(userId: string) {
    return prisma.favorite.count({ where: { userId } })
  },

  findManyPaginated(userId: string, params: PaginationParams): Promise<PaginatedResult<unknown>> {
    const { page, pageSize } = params
    const skip = (page - 1) * pageSize
    return Promise.all([
      prisma.favorite.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
        include: { article: { select: { id: true, title: true, slug: true, cover: true } } },
      }),
      prisma.favorite.count({ where: { userId } }),
    ]).then(([items, total]) => ({
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    }))
  },

  findByUserAndArticle(userId: string, articleId: string) {
    return prisma.favorite.findFirst({ where: { userId, articleId } })
  },

  create(userId: string, articleId: string) {
    return prisma.favorite.create({ data: { userId, articleId } })
  },

  delete(id: string) {
    return prisma.favorite.delete({ where: { id } })
  },
}

// ==================== Message ====================

export const messageRepository = {
  count(userId: string, unreadOnly = false) {
    return prisma.message.count({
      where: { userId, ...(unreadOnly ? { isRead: false } : {}) },
    })
  },

  findManyPaginated(userId: string, params: PaginationParams): Promise<PaginatedResult<unknown>> {
    const { page, pageSize } = params
    const skip = (page - 1) * pageSize
    return Promise.all([
      prisma.message.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
      prisma.message.count({ where: { userId } }),
    ]).then(([items, total]) => ({
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    }))
  },

  markAsRead(id: string) {
    return prisma.message.update({ where: { id }, data: { isRead: true } })
  },

  markAllAsRead(userId: string) {
    return prisma.message.updateMany({ where: { userId, isRead: false }, data: { isRead: true } })
  },
}

// ==================== PointLog ====================

export const pointLogRepository = {
  aggregateTotal(userId: string) {
    return prisma.pointLog.aggregate({ where: { userId }, _sum: { amount: true } })
  },

  findTodayCheckin(userId: string) {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    return prisma.pointLog.findFirst({
      where: { userId, reason: '每日签到', createdAt: { gte: today } },
    })
  },

  create(data: { userId: string; amount: number; reason: string }) {
    return prisma.pointLog.create({ data })
  },

  findManyPaginated(userId: string, params: PaginationParams): Promise<PaginatedResult<unknown>> {
    const { page, pageSize } = params
    const skip = (page - 1) * pageSize
    return Promise.all([
      prisma.pointLog.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
      prisma.pointLog.count({ where: { userId } }),
    ]).then(([items, total]) => ({
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    }))
  },
}

// ==================== Inquiry (for member view) ====================

export const memberInquiryRepository = {
  findByUser(userId: string) {
    return prisma.inquiry.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } })
  },
}

export const memberRepository = memberInquiryRepository
