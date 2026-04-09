/**
 * Safe Async — 异步操作安全包装
 *
 * 解决 fire-and-forget 异步操作静默吞错的问题。
 * 所有非关键异步操作必须通过 safeAsync 包装，确保错误被记录。
 */
import { logger } from './logger'

/**
 * 包装异步操作，失败时记录日志但不抛出
 *
 * @example
 * // 之前：静默吞错
 * prisma.article.update({ ... }).catch(() => {})
 *
 * // 之后：记录错误
 * safeAsync(prisma.article.update({ ... }), 'view-count-sync')
 */
export function safeAsync<T>(
  promise: Promise<T>,
  context: string,
  fallback?: T,
): Promise<T | undefined> {
  return promise.catch((err) => {
    logger.error(`[SafeAsync:${context}]`, err instanceof Error ? err.message : err)
    return fallback
  })
}

/**
 * 同步版本：直接执行异步操作，不等待结果
 * 适用于 truly fire-and-forget 的场景（如日志记录）
 */
export function fireAndForget(promise: Promise<unknown>, context: string): void {
  promise.catch((err) => {
    logger.error(`[FireAndForget:${context}]`, err instanceof Error ? err.message : err)
  })
}
