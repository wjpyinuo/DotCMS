import { errorMessage } from '../../utils/errors'
/**
 * 审计日志中间件 — 自动记录敏感操作
 *
 * 拦截 POST/PUT/DELETE 请求，记录到 operation_log 表
 * 仅记录敏感路径（用户、角色、配置、插件、系统）
 */
import type { Context, Next } from 'hono'
import { prisma } from '@dotcms/db'
import { logger } from '../utils/logger'

/** 需要审计的路径前缀 */
const AUDIT_PATHS = [
  '/api/v1/users',
  '/api/v1/roles',
  '/api/v1/config',
  '/api/v1/plugins',
  '/api/v1/system',
  '/api/v1/navigation',
  '/api/v1/categories',
  '/api/v1/media',
  '/api/v1/articles',  // 文章增删改
  '/api/v1/pages',
  '/api/v1/members',
]

/** HTTP 方法 → 操作名 */
const ACTION_MAP: Record<string, string> = {
  POST: '创建',
  PUT: '更新',
  PATCH: '更新',
  DELETE: '删除',
}

/**
 * 审计日志中间件
 */
export async function auditLog(c: Context, next: Next) {
  const method = c.req.method
  const action = ACTION_MAP[method]

  // 仅审计写操作
  if (!action) return next()

  const path = c.req.path
  const shouldAudit = AUDIT_PATHS.some(p => path.startsWith(p))
  if (!shouldAudit) return next()

  await next()

  // 仅在响应成功时记录（2xx/3xx）
  const status = c.res.status
  if (status >= 400) return

  try {
    const user = c.get('user')
    const userId = user?.id || 'anonymous'
    const module = path.split('/')[3] || 'unknown' // e.g. /api/v1/users → users
    const detail = `${method} ${path}`
    const ip = c.req.header('x-forwarded-for') || c.req.header('x-real-ip') || 'unknown'

    await prisma.operationLog.create({
      data: { userId, module, action, detail, ip },
    })
  } catch (err) {
    // 审计失败不影响业务
    logger.error(`[Audit] 写入失败: ${errorMessage(err)}`)
  }
}

/**
 * 手动记录审计（供路由内部调用）
 */
export async function logAudit(userId: string, module: string, action: string, detail: string, ip?: string) {
  try {
    await prisma.operationLog.create({
      data: { userId, module, action, detail, ip: ip || 'unknown' },
    })
  } catch (err) {
    logger.error(`[Audit] 手动写入失败: ${errorMessage(err)}`)
  }
}
