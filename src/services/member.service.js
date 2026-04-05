// 会员积分与等级服务
import prisma from '../database/prisma/client.js';
import { getConfig } from '../core/config.js';


// 等级配置（可后续从数据库读取）
const DEFAULT_LEVELS = [
  { level: 1, name: '普通会员', pointsRequired: 0 },
  { level: 2, name: '铜牌会员', pointsRequired: 100 },
  { level: 3, name: '银牌会员', pointsRequired: 500 },
  { level: 4, name: '金牌会员', pointsRequired: 2000 },
  { level: 5, name: '钻石会员', pointsRequired: 5000 },
];

// 积分规则
const POINTS_RULES = {
  register:    { points: 20,  desc: '注册奖励' },
  daily_login: { points: 5,   desc: '每日签到' },
  comment:     { points: 2,   desc: '发表评论' },
  favorite:    { points: 1,   desc: '收藏文章' },
  inquiry:     { points: 3,   desc: '提交询价' },
};

/**
 * 获取积分规则（支持从配置覆盖）
 */
export async function getPointsRules() {
  const custom = await getConfig('member.points_rules', '');
  if (custom) {
    try { return { ...POINTS_RULES, ...JSON.parse(custom) }; } catch {}
  }
  return POINTS_RULES;
}

/**
 * 添加积分
 */
export async function addPoints(userId, type, detail = '', customPoints = null) {
  const rules = await getPointsRules();
  const rule = rules[type];
  const points = customPoints ?? rule?.points ?? 0;

  if (points === 0) return null;

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new Error('用户不存在');

  const newBalance = user.points + points;
  if (newBalance < 0) throw new Error('积分不足');

  const [log] = await prisma.$transaction([
    prisma.pointsLog.create({
      data: {
        userId,
        points,
        type,
        detail: detail || rule?.desc || type,
        balance: newBalance,
      },
    }),
    prisma.user.update({
      where: { id: userId },
      data: { points: newBalance },
    }),
  ]);

  // 检查等级升级
  await checkLevelUp(userId, newBalance);

  return log;
}

/**
 * 每日签到
 */
export async function dailyCheckin(userId) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const existing = await prisma.pointsLog.findFirst({
    where: {
      userId,
      type: 'daily_login',
      createdAt: { gte: today },
    },
  });

  if (existing) {
    return { checked: true, message: '今日已签到' };
  }

  const log = await addPoints(userId, 'daily_login', '每日签到');
  return { checked: false, points: log?.points || 0, message: '签到成功' };
}

/**
 * 检查并更新等级
 */
async function checkLevelUp(userId, totalPoints) {
  let newLevel = 1;
  for (const lv of DEFAULT_LEVELS) {
    if (totalPoints >= lv.pointsRequired) {
      newLevel = lv.level;
    }
  }

  await prisma.user.update({
    where: { id: userId },
    data: { level: newLevel },
  });
}

/**
 * 获取等级列表
 */
export function getLevels() {
  return DEFAULT_LEVELS;
}

/**
 * 获取用户等级信息
 */
export async function getUserLevel(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { level: true, points: true },
  });
  if (!user) return null;

  const currentLevel = DEFAULT_LEVELS.find(l => l.level === user.level) || DEFAULT_LEVELS[0];
  const nextLevel = DEFAULT_LEVELS.find(l => l.level === user.level + 1);

  return {
    level: user.level,
    name: currentLevel.name,
    points: user.points,
    nextLevel: nextLevel ? {
      level: nextLevel.level,
      name: nextLevel.name,
      pointsRequired: nextLevel.pointsRequired,
      remaining: nextLevel.pointsRequired - user.points,
    } : null,
    progress: nextLevel
      ? Math.round(((user.points - currentLevel.pointsRequired) / (nextLevel.pointsRequired - currentLevel.pointsRequired)) * 100)
      : 100,
  };
}

/**
 * 发送站内消息
 */
export async function sendMessage(userId, title, content, type = 'system', link = '') {
  return prisma.message.create({
    data: { userId, title, content, type, link },
  });
}

/**
 * 批量发送站内消息
 */
export async function broadcastMessage(userIds, title, content, type = 'system', link = '') {
  return prisma.message.createMany({
    data: userIds.map(userId => ({ userId, title, content, type, link })),
  });
}

/**
 * 获取用户积分统计
 */
export async function getPointsStats(userId) {
  const [totalEarned, totalSpent, logs] = await Promise.all([
    prisma.pointsLog.aggregate({
      where: { userId, points: { gt: 0 } },
      _sum: { points: true },
    }),
    prisma.pointsLog.aggregate({
      where: { userId, points: { lt: 0 } },
      _sum: { points: true },
    }),
    prisma.pointsLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
  ]);

  return {
    earned: totalEarned._sum.points || 0,
    spent: Math.abs(totalSpent._sum.points || 0),
    recentLogs: logs,
  };
}
