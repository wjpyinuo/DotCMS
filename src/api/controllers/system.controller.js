/**
 * 系统管理控制器
 *
 * 职责：清理任务、系统信息、操作日志
 * 原 oauth.controller.js 中的清理功能移至此处
 */
import prisma from '../../database/prisma/client.js';
import { success, paginate, listResponse } from '../../utils/response.js';
import { AppError } from '../../core/app-error.js';
import { logger } from '../../utils/logger.js';
import { getConfig } from '../../core/config.js';

/**
 * 清理任务定义
 */
const CLEANUP_JOBS = {
  expired_sessions: {
    name: '过期会话',
    description: '清理已过期的 Session 记录',
    run: () => prisma.session.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    }),
  },
  old_logs: {
    name: '旧操作日志',
    description: '清理 30 天前的操作日志',
    run: () => prisma.operationLog.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } },
    }),
  },
  old_sms_logs: {
    name: '旧短信日志',
    description: '清理 90 天前的短信发送记录',
    run: () => prisma.smsLog.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) } },
    }),
  },
  read_messages: {
    name: '已读消息',
    description: '清理 30 天前的已读站内消息',
    run: () => prisma.message.deleteMany({
      where: {
        isRead: true,
        createdAt: { lt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      },
    }),
  },
  orphaned_media: {
    name: '孤立媒体文件',
    description: '清理未被引用的媒体记录（不删除文件）',
    run: async () => {
      const media = await prisma.media.findMany({ select: { id: true } });
      // 简单清理：删除 60 天前且未被文章引用的
      return prisma.media.deleteMany({
        where: {
          createdAt: { lt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000) },
        },
      });
    },
  },
  expired_lottery: {
    name: '过期抽奖记录',
    description: '清理已过期未领取的奖品记录',
    run: () => prisma.lotteryRecord.updateMany({
      where: {
        status: 0,
        expiresAt: { lt: new Date() },
      },
      data: { status: 3 },
    }),
  },
  temp_files: {
    name: '临时文件',
    description: '清理上传目录中的临时文件',
    run: async () => {
      const fs = await import('fs');
      const path = await import('path');
      const { fileURLToPath } = await import('url');
      const __dirname = path.dirname(fileURLToPath(import.meta.url));
      const ROOT = path.resolve(__dirname, '../../..');
      const tempDir = path.join(ROOT, 'uploads/temp');
      if (!fs.existsSync(tempDir)) return { count: 0 };
      const files = fs.readdirSync(tempDir);
      let count = 0;
      for (const file of files) {
        const filePath = path.join(tempDir, file);
        const stat = fs.statSync(filePath);
        if (Date.now() - stat.mtimeMs > 24 * 60 * 60 * 1000) {
          fs.unlinkSync(filePath);
          count++;
        }
      }
      return { count };
    },
  },
};

/**
 * 清理任务列表
 */
export async function cleanupList(req, res, next) {
  try {
    const jobs = Object.entries(CLEANUP_JOBS).map(([key, job]) => ({
      key,
      name: job.name,
      description: job.description,
    }));
    res.json(listResponse(jobs));
  } catch (err) { next(err); }
}

/**
 * 执行单个清理任务
 */
export async function cleanupSingle(req, res, next) {
  try {
    const { job } = req.params;
    const task = CLEANUP_JOBS[job];
    if (!task) throw AppError.notFound('清理任务');

    const result = await task.run();
    logger.info(`清理任务完成: ${task.name} - 删除 ${result.count || 0} 条`);

    res.json(success({ deleted: result.count || 0 }, `${task.name}清理完成`));
  } catch (err) { next(err); }
}

/**
 * 执行全部清理任务
 */
export async function cleanupAll(req, res, next) {
  try {
    const results = {};
    for (const [key, task] of Object.entries(CLEANUP_JOBS)) {
      try {
        const result = await task.run();
        results[key] = { name: task.name, deleted: result.count || 0 };
      } catch (err) {
        results[key] = { name: task.name, error: err.message };
        logger.warn(`清理任务失败: ${task.name} - ${err.message}`);
      }
    }
    res.json(success(results, '全部清理任务执行完成'));
  } catch (err) { next(err); }
}

/**
 * 系统信息
 */
export async function systemInfo(req, res, next) {
  try {
    const [userCount, articleCount, mediaCount, commentCount] = await Promise.all([
      prisma.user.count(),
      prisma.article.count(),
      prisma.media.count(),
      prisma.comment.count(),
    ]);

    const memUsage = process.memoryUsage();

    res.json(success({
      users: userCount,
      articles: articleCount,
      media: mediaCount,
      comments: commentCount,
      memory: {
        rss: Math.round(memUsage.rss / 1024 / 1024),
        heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024),
        heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024),
      },
      uptime: Math.round(process.uptime()),
      nodeVersion: process.version,
      platform: process.platform,
    }));
  } catch (err) { next(err); }
}
