/**
 * Hono RPC Client 类型占位
 *
 * 实际 AppType 由 @dotcms/api 包导出。
 * 此处提供类型占位，避免跨包引用导致 CI typecheck 失败。
 *
 * 前端用法（使用实际类型）：
 *   import type { AppType } from '@dotcms/api'
 *   const client = hc<AppType>('http://localhost:3000')
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AppType = any
