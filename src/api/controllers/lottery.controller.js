// 抽奖控制器 - 支持转盘/刮刮卡/九宫格/老虎机/红包雨
import prisma from '../../database/prisma/client.js';
import { success, paginate } from '../../utils/response.js';
import { logger } from '../../utils/logger.js';

// 操作日志记录
async function logAction(userId, action, detail, ip) {
  try {
    await prisma.operationLog.create({
      data: { userId, action, module: 'lottery', detail, ip: ip || '' },
    });
  } catch {}
}

// ========== 活动管理 ==========

/**
 * 获取活动列表（后台）
 */
export async function listActivities(req, res, next) {
  try {
    const { page = 1, pageSize = 20, status, keyword } = req.query;
    const where = {};
    if (status !== undefined) where.status = Number(status);
    if (keyword) {
      where.name = { contains: keyword };
    }

    const [list, total] = await Promise.all([
      prisma.lotteryActivity.findMany({
        where,
        include: {
          _count: { select: { prizes: true, records: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.lotteryActivity.count({ where }),
    ]);

    res.json(paginate(list, total, page, pageSize));
  } catch (err) { next(err); }
}

/**
 * 获取进行中的活动（前台）
 */
export async function activeActivities(req, res, next) {
  try {
    const now = new Date();
    const list = await prisma.lotteryActivity.findMany({
      where: {
        status: 1,
        OR: [
          { startTime: null, endTime: null },
          { startTime: { lte: now }, endTime: null },
          { startTime: null, endTime: { gte: now } },
          { startTime: { lte: now }, endTime: { gte: now } },
        ],
      },
      include: {
        prizes: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
      orderBy: { sortOrder: 'asc' },
    });

    res.json(success(list));
  } catch (err) { next(err); }
}

/**
 * 获取活动详情
 */
export async function getActivity(req, res, next) {
  try {
    const { id } = req.params;
    const activity = await prisma.lotteryActivity.findUnique({
      where: { id },
      include: {
        prizes: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
        },
        _count: { select: { records: true } },
      },
    });
    if (!activity) return res.status(404).json({ code: 404, message: '活动不存在' });
    res.json(success(activity));
  } catch (err) { next(err); }
}

/**
 * 创建活动（后台）
 */
export async function createActivity(req, res, next) {
  try {
    const {
      name, description, type, cover, status,
      startTime, endTime,
      userLevel, pointsCost, dailyLimit, totalLimit,
      newUserOnly, needSignin, minAmount,
      redbagTotal, redbagCount, redbagMin, redbagMax,
      prizes = [],
    } = req.body;

    if (!name) {
      return res.status(400).json({ code: 400, message: '活动名称必填' });
    }

    const activity = await prisma.lotteryActivity.create({
      data: {
        name,
        description: description || '',
        type: type || 'wheel',
        cover: cover || '',
        status: status ?? 0,
        startTime: startTime ? new Date(startTime) : null,
        endTime: endTime ? new Date(endTime) : null,
        userLevel: Number(userLevel) || 0,
        pointsCost: Number(pointsCost) || 0,
        dailyLimit: Number(dailyLimit) || 0,
        totalLimit: Number(totalLimit) || 0,
        newUserOnly: Boolean(newUserOnly),
        needSignin: Boolean(needSignin),
        minAmount: Number(minAmount) || 0,
        redbagTotal: Number(redbagTotal) || 0,
        redbagCount: Number(redbagCount) || 0,
        redbagMin: Number(redbagMin) || 0,
        redbagMax: Number(redbagMax) || 0,
        prizes: {
          create: prizes.map((p, i) => ({
            name: p.name,
            image: p.image || '',
            level: p.level || '',
            type: p.type || 'virtual',
            value: p.value || '',
            probability: Number(p.probability) || 0,
            stock: Number(p.stock) ?? 0,
            dailyLimit: Number(p.dailyLimit) || 0,
            sortOrder: p.sortOrder ?? i,
          })),
        },
      },
      include: { prizes: true },
    });

    res.status(201).json(success(activity, '活动创建成功'));
  } catch (err) { next(err); }
}

/**
 * 更新活动（后台）
 */
export async function updateActivity(req, res, next) {
  try {
    const { id } = req.params;
    const data = { ...req.body };

    // 类型转换
    if (data.startTime) data.startTime = new Date(data.startTime);
    if (data.endTime) data.endTime = new Date(data.endTime);
    if (data.userLevel !== undefined) data.userLevel = Number(data.userLevel);
    if (data.pointsCost !== undefined) data.pointsCost = Number(data.pointsCost);
    if (data.dailyLimit !== undefined) data.dailyLimit = Number(data.dailyLimit);
    if (data.totalLimit !== undefined) data.totalLimit = Number(data.totalLimit);

    const activity = await prisma.lotteryActivity.update({
      where: { id },
      data,
      include: { prizes: true },
    });

    res.json(success(activity, '更新成功'));
  } catch (err) { next(err); }
}

/**
 * 删除活动（后台）
 */
export async function removeActivity(req, res, next) {
  try {
    const { id } = req.params;
    await prisma.lotteryActivity.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}

// ========== 奖品管理 ==========

/**
 * 获取活动奖品列表
 */
export async function listPrizes(req, res, next) {
  try {
    const { activityId } = req.params;
    const prizes = await prisma.lotteryPrize.findMany({
      where: { activityId },
      orderBy: { sortOrder: 'asc' },
    });
    res.json(success(prizes));
  } catch (err) { next(err); }
}

/**
 * 添加奖品
 */
export async function createPrize(req, res, next) {
  try {
    const { activityId } = req.params;
    const { name, image, level, type, value, probability, stock, dailyLimit, sortOrder } = req.body;

    if (!name) return res.status(400).json({ code: 400, message: '奖品名称必填' });

    const prize = await prisma.lotteryPrize.create({
      data: {
        activityId,
        name,
        image: image || '',
        level: level || '',
        type: type || 'virtual',
        value: value || '',
        probability: Number(probability) || 0,
        stock: stock !== undefined ? Number(stock) : 0,
        dailyLimit: Number(dailyLimit) || 0,
        sortOrder: Number(sortOrder) || 0,
      },
    });

    res.status(201).json(success(prize, '奖品添加成功'));
  } catch (err) { next(err); }
}

/**
 * 更新奖品
 */
export async function updatePrize(req, res, next) {
  try {
    const { id } = req.params;
    const data = { ...req.body };
    if (data.probability !== undefined) data.probability = Number(data.probability);
    if (data.stock !== undefined) data.stock = Number(data.stock);
    if (data.dailyLimit !== undefined) data.dailyLimit = Number(data.dailyLimit);

    const prize = await prisma.lotteryPrize.update({
      where: { id },
      data,
    });

    res.json(success(prize, '更新成功'));
  } catch (err) { next(err); }
}

/**
 * 删除奖品
 */
export async function removePrize(req, res, next) {
  try {
    const { id } = req.params;
    await prisma.lotteryPrize.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}

// ========== 抽奖核心 ==========

/**
 * 参与抽奖（前台）
 */
export async function draw(req, res, next) {
  try {
    const { activityId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ code: 401, message: '请先登录' });
    }

    // 获取活动
    const activity = await prisma.lotteryActivity.findUnique({
      where: { id: activityId },
      include: {
        prizes: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });

    if (!activity) return res.status(404).json({ code: 404, message: '活动不存在' });
    if (activity.status !== 1) return res.status(400).json({ code: 400, message: '活动未开始或已结束' });

    // 检查时间
    const now = new Date();
    if (activity.startTime && now < activity.startTime) {
      return res.status(400).json({ code: 400, message: '活动尚未开始' });
    }
    if (activity.endTime && now > activity.endTime) {
      return res.status(400).json({ code: 400, message: '活动已结束' });
    }

    // 检查用户等级
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (activity.userLevel > 0 && (user.level || 1) < activity.userLevel) {
      return res.status(400).json({ code: 400, message: `需要会员等级 ${activity.userLevel} 才能参与` });
    }

    // 检查新用户限制
    if (activity.newUserOnly) {
      const userDrawCount = await prisma.lotteryDraw.count({
        where: { activityId, userId },
      });
      if (userDrawCount > 0) {
        return res.status(400).json({ code: 400, message: '该活动仅限新用户参与' });
      }
    }

    // 检查每日次数限制
    if (activity.dailyLimit > 0) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayCount = await prisma.lotteryDraw.count({
        where: {
          activityId,
          userId,
          createdAt: { gte: today },
        },
      });
      if (todayCount >= activity.dailyLimit) {
        return res.status(400).json({ code: 400, message: `今日抽奖次数已用完（每天${activity.dailyLimit}次）` });
      }
    }

    // 检查总次数限制
    if (activity.totalLimit > 0) {
      const totalCount = await prisma.lotteryDraw.count({
        where: { activityId, userId },
      });
      if (totalCount >= activity.totalLimit) {
        return res.status(400).json({ code: 400, message: '您的抽奖次数已用完' });
      }
    }

    // 检查积分
    if (activity.pointsCost > 0 && (user.points || 0) < activity.pointsCost) {
      return res.status(400).json({ code: 400, message: `积分不足，需要 ${activity.pointsCost} 积分` });
    }

    // 扣除积分
    if (activity.pointsCost > 0) {
      await prisma.$transaction([
        prisma.user.update({
          where: { id: userId },
          data: { points: { decrement: activity.pointsCost } },
        }),
        prisma.pointsLog.create({
          data: {
            userId,
            points: -activity.pointsCost,
            type: 'lottery_draw',
            detail: `抽奖消耗积分 - ${activity.name}`,
            balance: user.points - activity.pointsCost,
          },
        }),
      ]);
    }

    // ============ 抽奖算法 ============
    let selectedPrize = null;
    let isWin = false;

    if (activity.type === 'redbag') {
      // 红包雨：随机金额
      const amount = activity.redbagMin + Math.random() * (activity.redbagMax - activity.redbagMin);
      const roundedAmount = Math.round(amount * 100) / 100;

      selectedPrize = {
        name: `${roundedAmount}元红包`,
        type: 'cash',
        value: String(roundedAmount),
      };
      isWin = true;
    } else {
      // 概率抽奖
      const totalProb = activity.prizes.reduce((sum, p) => sum + p.probability, 0);
      const rand = Math.random() * totalProb;
      let cumulative = 0;

      for (const prize of activity.prizes) {
        cumulative += prize.probability;
        if (rand <= cumulative) {
          // 检查库存
          if (prize.stock === -1 || prize.stock > prize.drawn) {
            selectedPrize = prize;
            isWin = prize.type !== 'thanks';
          } else {
            // 库存不足，降级到谢谢参与
            selectedPrize = activity.prizes.find(p => p.type === 'thanks') || prize;
            isWin = false;
          }
          break;
        }
      }

      // 如果没选中任何奖品（概率总和<100），默认谢谢参与
      if (!selectedPrize) {
        selectedPrize = activity.prizes.find(p => p.type === 'thanks') || activity.prizes[0];
        isWin = selectedPrize?.type !== 'thanks';
      }
    }

    // 记录抽奖
    const drawRecord = await prisma.lotteryDraw.create({
      data: {
        activityId,
        userId,
        pointsUsed: activity.pointsCost,
        prizeId: selectedPrize?.id || null,
        prizeName: selectedPrize?.name || '谢谢参与',
        isWin,
        ip: req.ip || '',
      },
    });

    // 更新奖品已抽取数
    if (selectedPrize?.id && isWin) {
      await prisma.lotteryPrize.update({
        where: { id: selectedPrize.id },
        data: { drawn: { increment: 1 } },
      });

      // 创建中奖记录
      await prisma.lotteryRecord.create({
        data: {
          activityId,
          prizeId: selectedPrize.id,
          userId,
          prizeName: selectedPrize.name,
          prizeType: selectedPrize.type,
          prizeValue: selectedPrize.value,
          status: selectedPrize.type === 'thanks' ? 2 : 0,
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30天有效期
        },
      });

      // 如果是积分奖品，直接发放
      if (selectedPrize.type === 'points') {
        const points = Number(selectedPrize.value) || 0;
        if (points > 0) {
          const currentUser = await prisma.user.findUnique({ where: { id: userId } });
          await prisma.$transaction([
            prisma.user.update({
              where: { id: userId },
              data: { points: { increment: points } },
            }),
            prisma.pointsLog.create({
              data: {
                userId,
                points,
                type: 'lottery_win',
                detail: `抽奖获得积分 - ${selectedPrize.name}`,
                balance: (currentUser.points || 0) + points,
              },
            }),
            prisma.lotteryRecord.updateMany({
              where: { activityId, userId, prizeId: selectedPrize.id },
              data: { status: 2 },
            }),
          ]);
        }
      }
    }

    // 记录操作日志
    logAction(userId, 'lottery_draw', `抽奖活动 ${activity.name} - ${isWin ? '中奖: ' + selectedPrize.name : '未中奖'}`, req.ip);

    // WebSocket 广播中奖
    if (isWin) {
      try {
        const wsServer = req.app.get('wsServer');
        if (wsServer) {
          wsServer.broadcastWin(activityId, selectedPrize.name);
        }
      } catch {}
    }

    res.json(success({
      draw: drawRecord,
      prize: selectedPrize,
      isWin,
      message: isWin ? `恭喜获得：${selectedPrize.name}` : '谢谢参与，再接再厉！',
    }));
  } catch (err) { next(err); }
}

// ========== 中奖记录 ==========

/**
 * 获取我的中奖记录（前台）
 */
export async function myRecords(req, res, next) {
  try {
    const userId = req.user.id;
    const { page = 1, pageSize = 20 } = req.query;

    const [list, total] = await Promise.all([
      prisma.lotteryRecord.findMany({
        where: { userId },
        include: {
          activity: { select: { name: true, type: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.lotteryRecord.count({ where: { userId } }),
    ]);

    res.json(paginate(list, total, page, pageSize));
  } catch (err) { next(err); }
}

/**
 * 获取活动的中奖记录（后台/前台）
 */
export async function activityRecords(req, res, next) {
  try {
    const { activityId } = req.params;
    const { page = 1, pageSize = 20, status } = req.query;
    const where = { activityId };
    if (status !== undefined) where.status = Number(status);

    const [list, total] = await Promise.all([
      prisma.lotteryRecord.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.lotteryRecord.count({ where }),
    ]);

    res.json(paginate(list, total, page, pageSize));
  } catch (err) { next(err); }
}

/**
 * 领取奖品（前台）
 */
export async function claimPrize(req, res, next) {
  try {
    const { id } = req.params;
    const { claimInfo } = req.body;
    const userId = req.user.id;

    const record = await prisma.lotteryRecord.findFirst({
      where: { id, userId },
    });
    if (!record) return res.status(404).json({ code: 404, message: '记录不存在' });
    if (record.status !== 0) return res.status(400).json({ code: 400, message: '该奖品已领取或已过期' });

    // 检查是否过期
    if (record.expiresAt && new Date() > record.expiresAt) {
      await prisma.lotteryRecord.update({
        where: { id },
        data: { status: 3 },
      });
      return res.status(400).json({ code: 400, message: '奖品已过期' });
    }

    const updated = await prisma.lotteryRecord.update({
      where: { id },
      data: {
        status: 1,
        claimInfo: JSON.stringify(claimInfo || {}),
        claimedAt: new Date(),
      },
    });

    res.json(success(updated, '领取成功'));
  } catch (err) { next(err); }
}

/**
 * 发放奖品 - 管理员操作（后台）
 */
export async function deliverPrize(req, res, next) {
  try {
    const { id } = req.params;
    const record = await prisma.lotteryRecord.findUnique({ where: { id } });
    if (!record) return res.status(404).json({ code: 404, message: '记录不存在' });

    const updated = await prisma.lotteryRecord.update({
      where: { id },
      data: { status: 2 },
    });

    res.json(success(updated, '发放成功'));
  } catch (err) { next(err); }
}

// ========== 统计 ==========

/**
 * 抽奖活动统计（后台）
 */
export async function activityStats(req, res, next) {
  try {
    const { activityId } = req.params;

    const [activity, totalDraws, totalWins, records] = await Promise.all([
      prisma.lotteryActivity.findUnique({
        where: { id: activityId },
        include: {
          prizes: { orderBy: { sortOrder: 'asc' } },
          _count: { select: { records: true } },
        },
      }),
      prisma.lotteryDraw.count({ where: { activityId } }),
      prisma.lotteryDraw.count({ where: { activityId, isWin: true } }),
      prisma.lotteryRecord.groupBy({
        by: ['prizeName', 'status'],
        where: { activityId },
        _count: { id: true },
      }),
    ]);

    if (!activity) return res.status(404).json({ code: 404, message: '活动不存在' });

    // 每日参与人数（转换 BigInt 为普通数字避免 JSON 序列化错误）
    const rawDailyStats = await prisma.$queryRaw`
      SELECT DATE(createdAt) as date, COUNT(DISTINCT userId) as users, COUNT(*) as draws
      FROM LotteryDraw
      WHERE activityId = ${activityId}
      GROUP BY DATE(createdAt)
      ORDER BY date DESC
      LIMIT 30
    `;
    const dailyStats = rawDailyStats.map(row => ({
      date: row.date,
      users: Number(row.users),
      draws: Number(row.draws),
    }));

    res.json(success({
      activity,
      totalDraws,
      totalWins,
      winRate: totalDraws > 0 ? ((totalWins / totalDraws) * 100).toFixed(2) : 0,
      prizeStats: records,
      dailyStats,
    }));
  } catch (err) { next(err); }
}

/**
 * 我的抽奖历史（前台）
 */
export async function myDraws(req, res, next) {
  try {
    const userId = req.user.id;
    const { page = 1, pageSize = 20 } = req.query;

    const [list, total] = await Promise.all([
      prisma.lotteryDraw.findMany({
        where: { userId },
        include: {
          activity: { select: { name: true, type: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.lotteryDraw.count({ where: { userId } }),
    ]);

    res.json(paginate(list, total, page, pageSize));
  } catch (err) { next(err); }
}

/**
 * 活动中奖公告（前台）- 最近中奖列表
 */
export async function recentWinners(req, res, next) {
  try {
    const { activityId } = req.params;
    const limit = Number(req.query.limit) || 20;

    const winners = await prisma.lotteryRecord.findMany({
      where: {
        activityId,
        prizeType: { not: 'thanks' },
      },
      select: {
        prizeName: true,
        createdAt: true,
        prizeType: true,
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    res.json(success(winners));
  } catch (err) { next(err); }
}
