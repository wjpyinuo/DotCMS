import { Hono } from 'hono'
import { authGuard, requirePermission } from '../middleware/auth'
import { AppError } from '../utils/errors'

export const lotteryRoutes = new Hono()
  // 公开 — 活跃活动
  .get('/active', async (c) => {
    const { prisma } = await import('@dotcms/db')
    const activities = await prisma.lotteryActivity.findMany({
      where: { status: 1, startTime: { lte: new Date() }, endTime: { gte: new Date() } },
      include: { prizes: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } },
    })
    return c.json({ code: 200, data: activities })
  })
  .get('/activities/:id', async (c) => {
    const { prisma } = await import('@dotcms/db')
    const activity = await prisma.lotteryActivity.findUnique({
      where: { id: c.req.param('id') },
      include: { prizes: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } },
    })
    if (!activity) throw AppError.notFound('活动不存在')
    return c.json({ code: 200, data: activity })
  })
  // 抽奖
  .post('/activities/:activityId/draw', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    const activityId = c.req.param('activityId')

    const activity = await prisma.lotteryActivity.findUnique({ where: { id: activityId }, include: { prizes: true } })
    if (!activity || activity.status !== 1) throw AppError.badRequest('活动未开始或已结束')

    // 概率抽奖
    const rand = Math.random() * 100
    let cumulative = 0
    let wonPrize = null
    for (const prize of activity.prizes) {
      cumulative += prize.probability
      if (rand <= cumulative && prize.stock > prize.drawn) {
        wonPrize = prize
        break
      }
    }

    const draw = await prisma.lotteryDraw.create({
      data: {
        activityId, userId: user.id, drawCount: 1,
        prizeId: wonPrize?.id, prizeName: wonPrize?.name || '', isWin: !!wonPrize,
        ip: c.req.header('x-forwarded-for') || '',
      },
    })

    if (wonPrize) {
      await prisma.lotteryPrize.update({ where: { id: wonPrize.id }, data: { drawn: { increment: 1 } } })
      await prisma.lotteryRecord.create({
        data: { activityId, prizeId: wonPrize.id, userId: user.id, prizeName: wonPrize.name, prizeType: wonPrize.type, prizeValue: wonPrize.value },
      })
    }

    return c.json({ code: 200, message: wonPrize ? `恭喜获得 ${wonPrize.name}！` : '很遗憾，未中奖', data: { draw, prize: wonPrize } })
  })
  .get('/my-draws', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    const draws = await prisma.lotteryDraw.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 50 })
    return c.json({ code: 200, data: draws })
  })
  // 管理
  .get('/admin/activities', authGuard, requirePermission('lottery:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const activities = await prisma.lotteryActivity.findMany({ orderBy: { createdAt: 'desc' }, include: { _count: { select: { draws: true, prizes: true } } } })
    return c.json({ code: 200, data: activities })
  })
  .post('/admin/activities', authGuard, requirePermission('lottery:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const body = await c.req.json()
    const activity = await prisma.lotteryActivity.create({ data: body })
    return c.json({ code: 201, message: '创建成功', data: activity }, 201)
  })
  .put('/admin/activities/:id', authGuard, requirePermission('lottery:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const body = await c.req.json()
    const activity = await prisma.lotteryActivity.update({ where: { id: c.req.param('id') }, data: body })
    return c.json({ code: 200, message: '更新成功', data: activity })
  })
  .delete('/admin/activities/:id', authGuard, requirePermission('lottery:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.lotteryActivity.delete({ where: { id: c.req.param('id') } })
    return c.json({ code: 200, message: '删除成功' })
  })
  .post('/admin/activities/:activityId/prizes', authGuard, requirePermission('lottery:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const body = await c.req.json()
    const prize = await prisma.lotteryPrize.create({ data: { ...body, activityId: c.req.param('activityId') } })
    return c.json({ code: 201, message: '创建成功', data: prize }, 201)
  })
  .put('/admin/prizes/:id', authGuard, requirePermission('lottery:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    const prize = await prisma.lotteryPrize.update({ where: { id: c.req.param('id') }, data: await c.req.json() })
    return c.json({ code: 200, message: '更新成功', data: prize })
  })
  .delete('/admin/prizes/:id', authGuard, requirePermission('lottery:manage'), async (c) => {
    const { prisma } = await import('@dotcms/db')
    await prisma.lotteryPrize.delete({ where: { id: c.req.param('id') } })
    return c.json({ code: 200, message: '删除成功' })
  })
