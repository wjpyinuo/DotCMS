import { Hono } from 'hono'
import { authGuard } from '../../middleware/auth'
import { dashboardRepository } from '../../repositories/dashboard.repository'

export const dashboardRoutes = new Hono()
  .get('/overview', authGuard, async (c) => {
    const [articles, members, inquiries] = await Promise.all([
      dashboardRepository.countArticles(),
      dashboardRepository.countUsers(),
      dashboardRepository.countComments(),
    ])
    return c.json({ code: 200, data: { articles, members, inquiries, todayViews: 0, todayRegister: 0 } })
  })

  .get('/trends', authGuard, async (c) => {
    const days = 7
    const trends = []
    for (let i = days - 1; i >= 0; i--) {
      const date = new Date()
      date.setDate(date.getDate() - i)
      date.setHours(0, 0, 0, 0)
      const next = new Date(date)
      next.setDate(next.getDate() + 1)

      const [articleCount, memberCount] = await Promise.all([
        dashboardRepository.countArticles({ createdAt: { gte: date, lt: next } }),
        dashboardRepository.countUsers({ createdAt: { gte: date, lt: next } }),
      ])
      trends.push({ date: date.toISOString().split('T')[0], articles: articleCount, members: memberCount, views: 0 })
    }
    return c.json({ code: 200, data: trends })
  })
