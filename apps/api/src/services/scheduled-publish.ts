import { errorMessage } from '../utils/errors'
/**
 * 定时发布服务
 *
 * 扫描 scheduledAt <= now 且 status=0 的文章，自动发布。
 * 每分钟运行一次。
 */
import { logger } from '../utils/logger'
import { indexArticle } from './search'

let timer: ReturnType<typeof setInterval> | null = null

export function startScheduledPublish(): void {
  const INTERVAL_MS = 60_000 // 1 分钟

  timer = setInterval(async () => {
    try {
      const { prisma } = await import('@dotcms/db')

      // 查找到期的定时文章
      const articles = await prisma.article.findMany({
        where: {
          status: 0,
          deletedAt: null,
          publishedAt: { lte: new Date() },
        },
        select: { id: true, title: true },
        take: 50,
      })

      if (articles.length === 0) return

      const ids = articles.map((a) => a.id)
      await prisma.article.updateMany({
        where: { id: { in: ids } },
        data: { status: 1 },
      })

      logger.info(`[Scheduler] 定时发布 ${articles.length} 篇文章: ${articles.map((a) => a.title).join(', ')}`)

      // 重新索引到搜索引擎
      for (const article of articles) {
        const full = await prisma.article.findFirst({
          where: { id: article.id },
          select: {
            id: true,
            title: true,
            slug: true,
            excerpt: true,
            content: true,
            cover: true,
            categoryId: true,
            status: true,
            isTop: true,
            isRecommend: true,
            viewCount: true,
            seoKeywords: true,
            publishedAt: true,
            deletedAt: true,
            createdAt: true,
          },
        })
        if (full) {
          await indexArticle({
            ...full,
            content: full.content || '',
            cover: full.cover || '',
            excerpt: full.excerpt || '',
            seoKeywords: full.seoKeywords || '',
            publishedAt: full.publishedAt?.toISOString() || null,
            deletedAt: full.deletedAt?.toISOString() || null,
            createdAt: full.createdAt.toISOString(),
          })
        }
      }
    } catch (err: unknown) {
      logger.error('[Scheduler] 定时发布检查失败:', errorMessage(err))
    }
  }, INTERVAL_MS)

  logger.info('[Scheduler] 定时发布服务已启动（每 60 秒检查）')
}

export function stopScheduledPublish(): void {
  if (timer) {
    clearInterval(timer)
    timer = null
    logger.info('[Scheduler] 定时发布服务已停止')
  }
}
