import { DEFAULT_PAGE_SIZE } from '../../config/constants'
import { Hono } from 'hono'
import { authGuard } from '../../middleware/auth'
import { AppError } from '../../utils/errors'
import { favoriteRepository, messageRepository, pointLogRepository, memberInquiryRepository } from '../../repositories/member.repository'

export const memberRoutes = new Hono()
  .get('/dashboard', authGuard, async (c) => {
    const user = c.get('user')
    const [favorites, unreadMessages, points] = await Promise.all([
      favoriteRepository.count(user.id),
      messageRepository.count(user.id, true),
      pointLogRepository.aggregateTotal(user.id),
    ])
    return c.json({ code: 200, data: { totalPoints: points._sum.amount ?? 0, favorites, unreadMessages } })
  })
  .get('/favorites', authGuard, async (c) => {
    const user = c.get('user')
    const page = Number(c.req.query('page') ?? 1)
    const result = await favoriteRepository.findManyPaginated(user.id, { page, pageSize: DEFAULT_PAGE_SIZE })
    return c.json({ code: 200, data: { items: result.items, pagination: { page, pageSize: DEFAULT_PAGE_SIZE, total: result.total, totalPages: result.totalPages } } })
  })
  .post('/favorites/toggle', authGuard, async (c) => {
    const user = c.get('user')
    const { articleId } = await c.req.json()
    const existing = await favoriteRepository.findByUserAndArticle(user.id, articleId)
    if (existing) {
      await favoriteRepository.delete(existing.id)
      return c.json({ code: 200, message: '已取消收藏' })
    }
    await favoriteRepository.create(user.id, articleId)
    return c.json({ code: 200, message: '收藏成功' })
  })
  .get('/messages', authGuard, async (c) => {
    const user = c.get('user')
    const page = Number(c.req.query('page') ?? 1)
    const result = await messageRepository.findManyPaginated(user.id, { page, pageSize: DEFAULT_PAGE_SIZE })
    return c.json({ code: 200, data: { items: result.items, pagination: { page, pageSize: DEFAULT_PAGE_SIZE, total: result.total, totalPages: result.totalPages } } })
  })
  .put('/messages/:id/read', authGuard, async (c) => {
    await messageRepository.markAsRead(c.req.param('id'))
    return c.json({ code: 200, message: '已标记已读' })
  })
  .put('/messages/read-all', authGuard, async (c) => {
    const user = c.get('user')
    await messageRepository.markAllAsRead(user.id)
    return c.json({ code: 200, message: '全部已读' })
  })
  .get('/messages/unread', authGuard, async (c) => {
    const user = c.get('user')
    const count = await messageRepository.count(user.id, true)
    return c.json({ code: 200, data: { count } })
  })
  .post('/checkin', authGuard, async (c) => {
    const user = c.get('user')
    const existing = await pointLogRepository.findTodayCheckin(user.id)
    if (existing) throw AppError.badRequest('今天已经签到过了')
    const points = 10
    await pointLogRepository.create({ userId: user.id, amount: points, reason: '每日签到' })
    return c.json({ code: 200, message: `签到成功，获得 ${points} 积分`, data: { points } })
  })
  .get('/points', authGuard, async (c) => {
    const user = c.get('user')
    const page = Number(c.req.query('page') ?? 1)
    const result = await pointLogRepository.findManyPaginated(user.id, { page, pageSize: DEFAULT_PAGE_SIZE })
    return c.json({ code: 200, data: { items: result.items, pagination: { page, pageSize: DEFAULT_PAGE_SIZE, total: result.total, totalPages: result.totalPages } } })
  })
  .get('/inquiries', authGuard, async (c) => {
    const user = c.get('user')
    const items = await memberInquiryRepository.findByUser(user.id)
    return c.json({ code: 200, data: items })
  })
