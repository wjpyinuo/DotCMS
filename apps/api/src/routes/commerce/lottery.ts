import { Hono } from 'hono'
import { authGuard, requirePermission } from '../../middleware/auth'
import { AppError } from '../../utils/errors'
import { lotteryActivityRepository, lotteryPrizeRepository, lotteryDrawRepository, lotteryRecordRepository } from '../../repositories/lottery.repository'

export const lotteryRoutes = new Hono()
  .get('/active', async (c) => {
    const activities = await lotteryActivityRepository.findActive()
    return c.json({ code: 200, data: activities })
  })
  .get('/activities/:id', async (c) => {
    const activity = await lotteryActivityRepository.findByIdWithPrizes(c.req.param('id'))
    if (!activity) throw AppError.notFound('活动不存在')
    return c.json({ code: 200, data: activity })
  })
  .post('/activities/:activityId/draw', authGuard, async (c) => {
    const user = c.get('user')
    const activityId = c.req.param('activityId')
    const activity = await lotteryActivityRepository.findByIdWithAllPrizes(activityId)
    if (!activity || activity.status !== 1) throw AppError.badRequest('活动未开始或已结束')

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

    const draw = await lotteryDrawRepository.create({
      activityId, userId: user.id, drawCount: 1,
      prizeId: wonPrize?.id, prizeName: wonPrize?.name || '', isWin: !!wonPrize,
      ip: c.req.header('x-forwarded-for') || '',
    })

    if (wonPrize) {
      await lotteryPrizeRepository.incrementDrawn(wonPrize.id)
      await lotteryRecordRepository.create({
        activityId, prizeId: wonPrize.id, userId: user.id, prizeName: wonPrize.name, prizeType: wonPrize.type, prizeValue: wonPrize.value,
      })
    }

    return c.json({ code: 200, message: wonPrize ? `恭喜获得 ${wonPrize.name}！` : '很遗憾，未中奖', data: { draw, prize: wonPrize } })
  })
  .get('/my-draws', authGuard, async (c) => {
    const draws = await lotteryDrawRepository.findByUser(c.get('user').id)
    return c.json({ code: 200, data: draws })
  })
  .get('/admin/activities', authGuard, requirePermission('lottery:manage'), async (c) => {
    const activities = await lotteryActivityRepository.findAllAdmin()
    return c.json({ code: 200, data: activities })
  })
  .post('/admin/activities', authGuard, requirePermission('lottery:manage'), async (c) => {
    const body = await c.req.json()
    const activity = await lotteryActivityRepository.create(body)
    return c.json({ code: 201, message: '创建成功', data: activity }, 201)
  })
  .put('/admin/activities/:id', authGuard, requirePermission('lottery:manage'), async (c) => {
    const activity = await lotteryActivityRepository.update(c.req.param('id'), await c.req.json())
    return c.json({ code: 200, message: '更新成功', data: activity })
  })
  .delete('/admin/activities/:id', authGuard, requirePermission('lottery:manage'), async (c) => {
    await lotteryActivityRepository.delete(c.req.param('id'))
    return c.json({ code: 200, message: '删除成功' })
  })
  .post('/admin/activities/:activityId/prizes', authGuard, requirePermission('lottery:manage'), async (c) => {
    const prize = await lotteryPrizeRepository.create({ ...await c.req.json(), activityId: c.req.param('activityId') })
    return c.json({ code: 201, message: '创建成功', data: prize }, 201)
  })
  .put('/admin/prizes/:id', authGuard, requirePermission('lottery:manage'), async (c) => {
    const prize = await lotteryPrizeRepository.update(c.req.param('id'), await c.req.json())
    return c.json({ code: 200, message: '更新成功', data: prize })
  })
  .delete('/admin/prizes/:id', authGuard, requirePermission('lottery:manage'), async (c) => {
    await lotteryPrizeRepository.delete(c.req.param('id'))
    return c.json({ code: 200, message: '删除成功' })
  })
