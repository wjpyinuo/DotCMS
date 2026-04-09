/**
 * Hono RPC Client 类型
 * 前端通过此类型获得端到端类型安全
 *
 * 用法：
 *   import type { AppType } from '@dotcms/shared/api'
 *   const client = hc<AppType>('http://localhost:3000')
 */
export type { AppType } from '../../api/src/app'
