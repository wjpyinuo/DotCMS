/**
 * 定时清理调度器
 */
import { logger } from '../utils/logger'

let cleanupTimer: ReturnType<typeof setInterval> | null = null

const CLEANUP_INTERVAL = 6 * 60 * 60 * 1000 // 6 小时

export function startCleanupScheduler() {
  cleanupTimer = setInterval(async () => {
    try {
      const { prisma } = await import('@dotcms/db')

      // 清理 90 天前的操作日志
      const logDate = new Date()
      logDate.setDate(logDate.getDate() - 90)
      const logs = await prisma.operationLog.deleteMany({ where: { createdAt: { lt: logDate } } })
      if (logs.count > 0) logger.info(`[Jobs] 清理旧日志: ${logs.count} 条`)

      // 清理 30 天前已关闭的客服会话
      const sessionDate = new Date()
      sessionDate.setDate(sessionDate.getDate() - 30)
      const sessions = await prisma.customerServiceSession.deleteMany({
        where: { status: 2, closedAt: { lt: sessionDate } },
      })
      if (sessions.count > 0) logger.info(`[Jobs] 清理旧会话: ${sessions.count} 条`)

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
