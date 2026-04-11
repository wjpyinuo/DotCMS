import { syncViewCounts } from './views-sync'
import { prisma } from '../utils/prisma-client'
/**
 * 定时清理调度器
 */
import { logger } from '../utils/logger'

let cleanupTimer: ReturnType<typeof setInterval> | null = null

const CLEANUP_INTERVAL = 6 * 60 * 60 * 1000 // 6 小时

export function startCleanupScheduler() {
  cleanupTimer = setInterval(async () => {
    try {

      // 归档 90 天前的操作日志（先复制到归档表，再删除）
      const logDate = new Date()
      logDate.setDate(logDate.getDate() - 90)
      // 1. 归档到 operation_logs_archive
      const oldLogs = await prisma.operationLog.findMany({ where: { createdAt: { lt: logDate } }, take: 10000 })
      if (oldLogs.length > 0) {
        await prisma.operationLogArchive.createMany({
          data: oldLogs.map(l => ({ ...l, id: undefined, archivedAt: new Date() })),
          skipDuplicates: true,
        })
        // 2. 删除已归档的记录
        const deleted = await prisma.operationLog.deleteMany({ where: { id: { in: oldLogs.map(l => l.id) } } })
        logger.info(`[Jobs] 归档旧日志: ${deleted.count} 条`)
      }
      
      // 清理 30 天前已关闭的客服会话
      const sessionDate = new Date()
      sessionDate.setDate(sessionDate.getDate() - 30)
      const sessions = await prisma.customerServiceSession.deleteMany({
        where: { status: 2, closedAt: { lt: sessionDate } },
      })
      if (sessions.count > 0) logger.info(`[Jobs] 清理旧会话: ${sessions.count} 条`)


      // 归档 30 天前的抽奖记录
      const drawDate = new Date()
      drawDate.setDate(drawDate.getDate() - 30)
      const oldDraws = await prisma.lotteryDraw.findMany({ where: { createdAt: { lt: drawDate } }, take: 10000 })
      if (oldDraws.length > 0) {
        await prisma.lotteryDrawArchive.createMany({
          data: oldDraws.map(d => ({ ...d, id: undefined, archivedAt: new Date() })),
          skipDuplicates: true,
        })
        const drawDeleted = await prisma.lotteryDraw.deleteMany({ where: { id: { in: oldDraws.map(d => d.id) } } })
        logger.info(`[Jobs] 归档旧抽奖记录: ${drawDeleted.count} 条`)
      }
      logger.debug('[Jobs] 定时清理完成')
    } catch (err) {
      logger.error('[Jobs] 清理任务失败:', err)
    }
  }, CLEANUP_INTERVAL)

  logger.info('[Jobs] 定时清理调度器已启动 (每6小时)')
}

export function stopCleanupScheduler() {
  if (cleanupTimer) {
    clearInterval(cleanupTimer)
    cleanupTimer = null
    logger.info('[Jobs] 定时清理调度器已停止')
  }
}

// 浏览量同步定时器（每 5 分钟）
let viewSyncTimer: ReturnType<typeof setInterval> | null = null

export function startViewSync() {
  if (viewSyncTimer) return
  viewSyncTimer = setInterval(async () => {
    try { await syncViewCounts() } catch { /* 静默 */ }
  }, 5 * 60 * 1000)
  viewSyncTimer.unref()
}

export function stopViewSync() {
  if (viewSyncTimer) { clearInterval(viewSyncTimer); viewSyncTimer = null }
}
