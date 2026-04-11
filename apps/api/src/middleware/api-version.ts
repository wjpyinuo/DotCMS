/**
 * API 版本管理中间件
 *
 * 功能：
 *   - 版本协商：支持 URL 路径 (/api/v1/) 和 Accept 头 (application/vnd.dotcms.v1+json)
 *   - 废弃策略：标记废弃版本，在响应头中通知客户端 + 配置驱动
 *   - 版本信息注入：将当前 API 版本注入 context
 *   - 版本状态端点：/api/versions 返回所有版本状态
 *
 * 版本生命周期：
 *   active    → 正常服务，推荐使用
 *   deprecated → 仍可用，但 Sunset 头已设置，建议迁移
 *   sunset    → 已停止服务，返回 410 Gone
 *
 * 废弃时间线：
 *   发布新版本 → 旧版本标记 deprecated，Sunset 日期 ≥ 90 天后
 *   Sunset 到期 → 旧版本标记 sunset，返回 410 Gone + 迁移指引
 */
import type { Context, Next } from 'hono'
import { Hono } from 'hono'
import { logger } from '../utils/logger'

/** 当前活跃版本 */
export const CURRENT_API_VERSION = 'v1'

/** 支持的所有版本 */
export const SUPPORTED_VERSIONS = ['v1'] as const

/** 版本状态 */
export type VersionStatus = 'active' | 'deprecated' | 'sunset'

/** 版本配置 */
interface VersionConfig {
  status: VersionStatus
  /** 废弃日期 (ISO 8601) */
  deprecatedAt?: string
  /** 停止服务日期 (ISO 8601) */
  sunsetAt?: string
  /** 替代版本 */
  replacement?: string
  /** 迁移文档 URL */
  migrationGuide?: string
  /** 废弃原因 */
  reason?: string
}

/**
 * 版本配置表
 *
 * 添加新版本时：
 *   1. 在 SUPPORTED_VERSIONS 中添加
 *   2. 在此表中添加旧版本的 deprecated/sunset 配置
 *   3. 更新路由注册（route-registry.ts）
 */
const VERSION_CONFIGS: Record<string, VersionConfig> = {
  v1: { status: 'active' },
  // 未来示例：
  // v0: {
  //   status: 'deprecated',
  //   deprecatedAt: '2026-06-01',
  //   sunsetAt: '2026-12-31',
  //   replacement: 'v1',
  //   migrationGuide: 'https://docs.dotcms.com/api/migration/v0-to-v1',
  //   reason: 'v0 的分页格式已更新，v1 使用标准 Pagination 结构',
  // },
}

/**
 * 解析 Accept 头中的版本号
 * 支持格式: application/vnd.dotcms.v1+json
 */
function parseAcceptVersion(accept: string): string | null {
  const match = accept.match(/application\/vnd\.dotcms\.(v\d+)\+json/)
  return match?.[1] ?? null
}

/**
 * 版本管理中间件
 */
export function apiVersionMiddleware() {
  return async (c: Context, next: Next) => {
    const path = c.req.path

    // 1. 从路径提取版本：/api/v1/... → v1
    const pathVersion = path.match(/\/api\/(v\d+)\//)?.[1]

    // 2. 从 Accept 头提取版本
    const accept = c.req.header('Accept') || ''
    const acceptVersion = parseAcceptVersion(accept)

    // 3. 优先使用路径版本，其次 Accept 头，最后默认
    const version = pathVersion || acceptVersion || CURRENT_API_VERSION

    // 注入版本到 context
    c.set('apiVersion', version)

    // 检查版本状态
    const config = VERSION_CONFIGS[version]

    if (!config || config.status === 'sunset') {
      // 已停止服务的版本
      return c.json(
        {
          code: 410,
          message: `API 版本 ${version} 已停止服务`,
          data: {
            version,
            replacement: config?.replacement,
            migrationGuide: config?.migrationGuide,
          },
        },
        410,
      )
    }

    await next()

    // 添加版本响应头
    c.header('X-API-Version', version)

    // 废弃版本警告
    if (config.status === 'deprecated') {
      if (config.sunsetAt) c.header('Sunset', config.sunsetAt)
      c.header('Deprecation', 'true')
      if (config.replacement) {
        c.header('Link', `</api/${config.replacement}/>; rel="successor-version"`)
      }

      // 记录废弃版本使用（采样 1%，避免日志过多）
      if (Math.random() < 0.01) {
        logger.warn(
          `[API] 使用已废弃版本 ${version}: ${c.req.method} ${path} — 原因: ${config.reason || '请迁移到 ' + config.replacement}`,
        )
      }
    }
  }
}

/**
 * 版本状态端点
 * GET /api/versions
 */
export const versionRoutes = new Hono().get('/versions', (c) => {
  const versions = Object.entries(VERSION_CONFIGS).map(([version, config]) => ({
    version,
    status: config.status,
    deprecatedAt: config.deprecatedAt,
    sunsetAt: config.sunsetAt,
    replacement: config.replacement,
    migrationGuide: config.migrationGuide,
    reason: config.reason,
  }))

  return c.json({
    code: 200,
    data: {
      current: CURRENT_API_VERSION,
      supported: SUPPORTED_VERSIONS,
      versions,
    },
  })
})

// 扩展 Hono Context
declare module 'hono' {
  interface ContextVariableMap {
    apiVersion: string
  }
}
