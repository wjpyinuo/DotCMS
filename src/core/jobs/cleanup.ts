// 定时清理任务 — 日志清理/临时文件/过期数据
import prisma from '../../database/prisma/client.js';
import { getConfig } from '../config.js';
import { logger } from '../../utils/logger.js';
import { cleanupAntiCheatRecords } from '../../middleware/antiCheat.js';
import { cleanupPermissionCache } from '../../api/middleware/auth.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

// ========== 清理任务注册 ==========
const cleanupJobs = [];

function registerJob(name, fn, defaultInterval = 3600000) {
  cleanupJobs.push({ name, fn, defaultInterval });
}

/**
 * 1. 操作日志清理 — 删除 N 天前的日志
 */
registerJob('operation_logs', async () => {
  const retainDays = Number(await getConfig('cleanup.log_retain_days', '30'));
  if (retainDays <= 0) return { cleaned: 0, message: '日志清理已禁用' };

  const result = await prisma.$executeRaw`
    DELETE FROM OperationLog WHERE createdAt < datetime('now', '-${retainDays} days')
  `.catch(() => 0);

  logger.info(`[Cleanup] 操作日志清理: 删除 ${result} 条 (${retainDays}天前)`);
  return { cleaned: result, retainDays };
}, 86400000); // 每天执行一次

/**
 * 2. 短信日志清理
 */
registerJob('sms_logs', async () => {
  const retainDays = Number(await getConfig('cleanup.sms_retain_days', '7'));
  if (retainDays <= 0) return { cleaned: 0 };

  const result = await prisma.$executeRaw`
    DELETE FROM SmsLog WHERE createdAt < datetime('now', '-${retainDays} days')
  `.catch(() => 0);

  logger.info(`[Cleanup] 短信日志清理: 删除 ${result} 条`);
  return { cleaned: result, retainDays };
}, 86400000);

/**
 * 3. 临时文件清理 — 清理 uploads 下超过 N 天未访问的临时文件
 */
registerJob('temp_files', async () => {
  const tempDir = path.join(ROOT, 'uploads', 'temp');
  if (!fs.existsSync(tempDir)) return { cleaned: 0 };

  const maxAge = Number(await getConfig('cleanup.temp_max_age_hours', '24'));
  const maxAgeMs = maxAge * 3600 * 1000;
  let cleaned = 0;
  let freedSpace = 0;

  const walk = (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        // 删除空目录
        try { fs.rmdirSync(fullPath); } catch {}
      } else {
        const stat = fs.statSync(fullPath);
        const age = Date.now() - stat.mtimeMs;
        if (age > maxAgeMs) {
          freedSpace += stat.size;
          fs.unlinkSync(fullPath);
          cleaned++;
        }
      }
    }
  };

  walk(tempDir);

  if (cleaned > 0) {
    logger.info(`[Cleanup] 临时文件清理: ${cleaned} 个文件, 释放 ${(freedSpace / 1024 / 1024).toFixed(2)} MB`);
  }

  return { cleaned, freedSpace, maxAgeHours: maxAge };
}, 3600000); // 每小时执行一次

/**
 * 4. 过期 Session/Token 清理（如果存在 Session 表）
 */
registerJob('expired_sessions', async () => {
  const result = await prisma.$executeRaw`
    DELETE FROM Session WHERE expiresAt < datetime('now')
  `.catch(() => 0);

  return { cleaned: result };
}, 3600000);

/**
 * 5. 软删除的数据清理 — 彻底删除标记为删除的数据
 */
registerJob('soft_deleted', async () => {
  const retainDays = Number(await getConfig('cleanup.soft_delete_retain_days', '30'));
  if (retainDays <= 0) return { cleaned: 0 };

  // 清理回收站文章
  const articles = await prisma.$executeRaw`
    DELETE FROM Article WHERE status = -1 AND updatedAt < datetime('now', '-${retainDays} days')
  `.catch(() => 0);

  // 清理禁用用户（可选）
  // const users = await prisma.$executeRaw`
  //   DELETE FROM User WHERE status = -1 AND updatedAt < datetime('now', '-${retainDays} days')
  // `.catch(() => 0);

  if (articles > 0) {
    logger.info(`[Cleanup] 软删除清理: ${articles} 篇文章`);
  }

  return { articles };
}, 86400000);

/**
 * 6. 僵尸文件清理 — 数据库记录存在但文件已删除的媒体
 */
registerJob('orphan_media', async () => {
  const medias = await prisma.media.findMany({ select: { id: true, path: true } });
  let cleaned = 0;

  for (const media of medias) {
    const fullPath = path.join(ROOT, media.path);
    if (!fs.existsSync(fullPath)) {
      await prisma.media.delete({ where: { id: media.id } }).catch(() => {});
      cleaned++;
    }
  }

  if (cleaned > 0) {
    logger.info(`[Cleanup] 僵尸媒体清理: ${cleaned} 条记录`);
  }

  return { cleaned };
}, 86400000);

/**
 * 7. 日志文件轮转 — 超过指定大小的日志文件归档
 */
registerJob('log_rotation', async () => {
  const logDir = path.join(ROOT, 'logs');
  if (!fs.existsSync(logDir)) return { rotated: 0 };

  const maxSize = Number(await getConfig('cleanup.log_max_size_mb', '100'));
  const maxSizeBytes = maxSize * 1024 * 1024;
  let rotated = 0;

  const files = fs.readdirSync(logDir).filter(f => f.endsWith('.log'));
  for (const file of files) {
    const filePath = path.join(logDir, file);
    const stat = fs.statSync(filePath);
    if (stat.size > maxSizeBytes) {
      const archiveName = `${file}.${Date.now()}.bak`;
      fs.renameSync(filePath, path.join(logDir, archiveName));
      logger.info(`[Cleanup] 日志轮转: ${file} -> ${archiveName}`);
      rotated++;
    }
  }

  return { rotated, maxSizeMb: maxSize };
}, 86400000);

/**
 * 8. 防作弊记录清理
 */
registerJob('anti_cheat', async () => {
  cleanupAntiCheatRecords();
  logger.info('[Cleanup] 防作弊记录清理完成');
  return { cleaned: true };
}, 3600000);

/**
 * 8b. 权限缓存清理
 */
registerJob('permission_cache', async () => {
  const cleaned = cleanupPermissionCache();
  if (cleaned > 0) {
    logger.info(`[Cleanup] 权限缓存清理: ${cleaned} 条过期记录`);
  }
  return { cleaned };
}, 3600000);

/**
 * 9. 过期抽奖活动自动结束
 */
registerJob('expired_lottery', async () => {
  const now = new Date();
  const result = await prisma.lotteryActivity.updateMany({
    where: {
      status: 1,
      endTime: { lt: now },
    },
    data: { status: 3 },
  });
  if (result.count > 0) {
    logger.info(`[Cleanup] 自动结束过期抽奖活动: ${result.count} 个`);
  }
  return { closed: result.count };
}, 3600000);

/**
 * 10. 过期中奖记录标记
 */
registerJob('expired_prizes', async () => {
  const now = new Date();
  const result = await prisma.lotteryRecord.updateMany({
    where: {
      status: 0,
      expiresAt: { lt: now },
    },
    data: { status: 3 },
  });
  if (result.count > 0) {
    logger.info(`[Cleanup] 标记过期奖品: ${result.count} 条`);
  }
  return { expired: result.count };
}, 86400000);

/**
 * 执行所有清理任务
 */
export async function runAllCleanups() {
  const results = {};
  for (const job of cleanupJobs) {
    try {
      results[job.name] = await job.fn();
    } catch (err) {
      results[job.name] = { error: err.message };
      logger.error(`[Cleanup] ${job.name} 失败:`, err);
    }
  }
  return results;
}

/**
 * 执行指定清理任务
 */
export async function runCleanup(jobName) {
  const job = cleanupJobs.find(j => j.name === jobName);
  if (!job) throw new Error(`未知清理任务: ${jobName}`);
  return job.fn();
}

/**
 * 获取清理任务列表
 */
export function getCleanupJobs() {
  return cleanupJobs.map(j => ({
    name: j.name,
    interval: j.defaultInterval,
    intervalHuman: formatInterval(j.defaultInterval),
  }));
}

function formatInterval(ms) {
  const hours = ms / 3600000;
  if (hours >= 24) return `每${hours / 24}天`;
  return `每${hours}小时`;
}

/**
 * 启动定时清理调度器
 */
let timers = [];

export function startCleanupScheduler() {
  // 停止已有调度
  stopCleanupScheduler();

  for (const job of cleanupJobs) {
    const timer = setInterval(async () => {
      try {
        const configKey = `cleanup.${job.name}_enabled`;
        const enabled = await getConfig(configKey, '1');
        if (enabled !== '1') return;

        await job.fn();
      } catch (err) {
        logger.error(`[Cleanup Scheduler] ${job.name} 执行失败:`, err);
      }
    }, job.defaultInterval);

    timers.push(timer);
  }

  logger.info(`[Cleanup] 定时清理已启动 (${cleanupJobs.length} 个任务)`);
}

export function stopCleanupScheduler() {
  timers.forEach(t => clearInterval(t));
  timers = [];
}

export default { runAllCleanups, runCleanup, getCleanupJobs, startCleanupScheduler, stopCleanupScheduler };
