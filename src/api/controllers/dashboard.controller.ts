// 仪表盘 / 统计控制器
import prisma from '../../database/prisma/client.js';
import { success } from '../../utils/response.js';


import { AppError } from '../../core/app-error.js';
/**
 * 统计概览
 */
export async function overview(req, res, next) {
  try {
    const [
      articleCount, pageCount, userCount, mediaCount,
      commentCount, publishedArticles, draftArticles,
      recentArticles, recentUsers, recentLogs,
    ] = await Promise.all([
      prisma.article.count(),
      prisma.page.count(),
      prisma.user.count(),
      prisma.media.count(),
      prisma.comment.count(),
      prisma.article.count({ where: { status: 1 } }),
      prisma.article.count({ where: { status: 0 } }),
      prisma.article.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        select: { id: true, title: true, status: true, createdAt: true, viewCount: true },
      }),
      prisma.user.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        select: { id: true, username: true, nickname: true, createdAt: true },
      }),
      prisma.operationLog.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { nickname: true, username: true } } },
      }),
    ]);

    res.json(success({
      stats: {
        articles: articleCount,
        pages: pageCount,
        users: userCount,
        media: mediaCount,
        comments: commentCount,
        published: publishedArticles,
        drafts: draftArticles,
      },
      recent: {
        articles: recentArticles,
        users: recentUsers,
        logs: recentLogs,
      },
    }));
  } catch (err) { next(err); }
}

/**
 * 访问趋势（模拟数据，可对接统计服务）
 */
export async function trends(req, res, next) {
  try {
    const { days = 7 } = req.query;
    const data = [];
    for (let i = Number(days) - 1; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      data.push({
        date: date.toISOString().split('T')[0],
        views: Math.floor(Math.random() * 500) + 100,
        visitors: Math.floor(Math.random() * 200) + 50,
      });
    }
    res.json(success(data));
  } catch (err) { next(err); }
}

/**
 * 系统信息
 */
export async function systemInfo(req, res, next) {
  try {
    import { getInstallInfo } from '../core/installer/check.js';
    const info = getInstallInfo();

    res.json(success({
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      uptime: Math.floor(process.uptime()),
      memory: {
        rss: Math.round(process.memoryUsage().rss / 1024 / 1024),
        heapUsed: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        heapTotal: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
      },
      install: info,
      version: '1.0.0',
    }));
  } catch (err) { next(err); }
}
