import { Hono } from 'hono'
import { authGuard } from '../middleware/auth'
import { AppError } from '../utils/errors'

export const memberRoutes = new Hono()
  .get('/dashboard', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    const [favorites, unreadMessages, points] = await Promise.all([
      prisma.favorite.count({ where: { userId: user.id } }),
      prisma.message.count({ where: { userId: user.id, isRead: false } }),
      prisma.pointLog.aggregate({ where: { userId: user.id }, _sum: { amount: true } }),
    ])
    return c.json({ code: 200, data: { totalPoints: points._sum.amount ?? 0, favorites, unreadMessages } })
  })
  .get('/favorites', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    const page = Number(c.req.query('page') ?? 1)
    const [items, total] = await Promise.all([
      prisma.favorite.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 20, take: 20, include: { article: { select: { id: true, title: true, slug: true, cover: true } } } }),
      prisma.favorite.count({ where: { userId: user.id } }),
    ])
    return c.json({ code: 200, data: { items, pagination: { page, pageSize: 20, total, totalPages: Math.ceil(total / 20) } } })
  })
  .post('/favorites/toggle', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    const { articleId } = await c.req.json()
    const existing = await prisma.favorite.findFirst({ where: { userId: user.id, articleId } })
    if (existing) {
      await prisma.favorite.delete({ where: { id: existing.id } })
      return c.json({ code: 200, message: '已取消收藏' })
    }
    await prisma.favorite.create({ data: { userId: user.id, articleId } })
    return c.json({ code: 200, message: '收藏成功' })
  })
  .get('/messages', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    const page = Number(c.req.query('page') ?? 1)
    const [items, total] = await Promise.all([
      prisma.message.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 20, take: 20 }),
      prisma.message.count({ where: { userId: user.id } }),
    ])
    return c.json({ code: 200, data: { items, pagination: { page, pageSize: 20, total, totalPages: Math.ceil(total / 20) } } })
  })
  .put('/messages/:id/read', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.message.update({ where: { id: c.req.param('id') }, data: { isRead: true } })
    return c.json({ code: 200, message: '已标记已读' })
  })
  .put('/messages/read-all', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    await prisma.message.updateMany({ where: { userId: user.id, isRead: false }, data: { isRead: true } })
    return c.json({ code: 200, message: '全部已读' })
  })
  .get('/messages/unread', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    const count = await prisma.message.count({ where: { userId: user.id, isRead: false } })
    return c.json({ code: 200, data: { count } })
  })
  // 签到
  .post('/checkin', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const existing = await prisma.pointLog.findFirst({
      where: { userId: user.id, reason: '每日签到', createdAt: { gte: today } },
    })
    if (existing) throw AppError.badRequest('今天已经签到过了')

    const points = 10
    await prisma.pointLog.create({ data: { userId: user.id, amount: points, reason: '每日签到' } })
    return c.json({ code: 200, message: `签到成功，获得 ${points} 积分`, data: { points } })
  })
  .get('/points', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    const page = Number(c.req.query('page') ?? 1)
    const [items, total] = await Promise.all([
      prisma.pointLog.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 20, take: 20 }),
      prisma.pointLog.count({ where: { userId: user.id } }),
    ])
    return c.json({ code: 200, data: { items, pagination: { page, pageSize: 20, total, totalPages: Math.ceil(total / 20) } } })
  })
  // 询价
  .get('/inquiries', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    const items = await prisma.inquiry.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' } })
    return c.json({ code: 200, data: items })
  })
