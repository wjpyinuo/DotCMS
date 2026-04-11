/**
 * 浏览量定时同步 — Redis buffer → MySQL
 * 每 5 分钟批量将 Redis 中的浏览量增量写回 article.viewCount
 */
import { prisma } from '../utils/prisma-client'
import { getRedisClient } from './cache'
import { logger } from '../utils/logger'

const BATCH_SIZE = 100

export async function syncViewCounts(): Promise<number> {
  const redis = getRedisClient()
  if (!redis || redis.status !== 'ready') return 0

  const keys = await redis.keys('views:buffer:article:*')
  if (keys.length === 0) return 0

  let synced = 0

  for (let i = 0; i < keys.length; i += BATCH_SIZE) {
    const batch = keys.slice(i, i + BATCH_SIZE)

    const pipeline = redis.pipeline()
    for (const key of batch) pipeline.get(key)
    const results = await pipeline.exec()
    if (!results) continue

    const updates: { id: string; count: number }[] = []
    const delKeys: string[] = []

    for (let j = 0; j < batch.length; j++) {
      const [err, val] = results[j]
      if (err || !val) continue

      const articleId = batch[j].replace('views:buffer:article:', '')
      const count = parseInt(val as string, 10)
      if (count > 0 && articleId) {
        updates.push({ id: articleId, count })
        delKeys.push(batch[j])
      }
    }

    for (const { id, count } of updates) {
      try {
        await prisma.article.update({
          where: { id },
          data: { viewCount: { increment: count } },
        })
        synced++
      } catch (err) {
        logger.warn(`[ViewsSync] 更新文章 ${id} 浏览量失败:`, err)
      }
    }

    if (delKeys.length > 0) {
      await redis.del(...delKeys)
    }
  }

  if (synced > 0) {
    logger.info(`[ViewsSync] 已同步 ${synced} 篇文章的浏览量`)
  }
  return synced
}
