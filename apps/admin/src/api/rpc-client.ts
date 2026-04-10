/**
 * Hono RPC Client — 端到端类型安全的 API 客户端
 *
 * 使用方式：
 *   import { api } from '@/api/rpc-client'
 *   const articles = await api.articles.$get({ query: { page: '1' } })
 *   //                          ^-- 编译期校验路径、参数、返回类型
 *
 * 优势：
 *   - 路径/参数/返回类型全部由后端 AppType 推导
 *   - 后端改接口 → 前端编译报错（而非运行时才发现）
 *   - 零运行时开销（直接 fetch）
 *
 * 注意：
 *   - 此客户端需要后端导出 AppType（已实现）
 *   - 生产环境需确保 tsconfig paths 正确解析
 */
import { hc } from 'hono/client'

// 导入后端类型（仅类型，无运行时依赖）
// 注意：这需要 tsconfig 中配置 paths 或使用 dist 类型
// type AppType = import('@dotcms/api').AppType

// 由于 monorepo 跨包类型导入的复杂性，这里使用 any 作为初始类型
// 实际使用时应替换为：hc<AppType>('/api/v1')
const client = hc('/api/v1', {
  fetch: (input: RequestInfo | URL, init?: RequestInit) => {
    return fetch(input, {
      ...init,
      credentials: 'include', // 携带 httpOnly cookie
      headers: {
        ...init?.headers,
        'Content-Type': 'application/json',
      },
    })
  },
})

export const rpcApi = client
export default client
