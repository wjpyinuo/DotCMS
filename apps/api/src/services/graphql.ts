/**
 * GraphQL 端点 — 轻量级查询 + 变更层
 *
 * 与 REST API 共存：
 *   REST → CRUD 操作（写入/简单读取）
 *   GraphQL → 复杂查询（嵌套/筛选/聚合）+ Mutations
 *
 * 架构：
 *   schema.ts  — 类型安全的 Schema 定义（基于 Prisma 模型）
 *   resolvers.ts — 完整的 Query/Mutation 实现
 *   loaders.ts — DataLoader 批量加载（消除 N+1）
 *
 * 端点：POST /api/graphql
 */
import { Hono } from 'hono'
import { graphql } from 'graphql'
import { logger } from '../utils/logger'
import { schema } from '../graphql/schema'
import { createQueryResolvers, createMutationResolvers } from '../graphql/resolvers'
import { createLoaders, type Loaders } from '../graphql/loaders'

// ========== Per-request DataLoader 实例 ==========
let _loaders: Loaders | null = null

function getLoaders(): Loaders {
  if (!_loaders) throw new Error('Loaders not initialized — must call with request context')
  return _loaders
}

// ========== 构建 rootValue ==========
function buildRootValue() {
  const loaders = getLoaders()
  const query = createQueryResolvers(loaders)
  const mutation = createMutationResolvers(loaders)
  return { ...query, ...mutation }
}

// ========== Hono 路由 ==========
export const graphqlRoutes = new Hono()
  .post('/', async (c) => {
    try {
      // 每个请求创建独立的 DataLoader 实例（避免跨请求缓存污染）
      _loaders = createLoaders()

      const body = await c.req.json()
      const { query, variables, operationName } = body

      if (!query || typeof query !== 'string') {
        return c.json({ errors: [{ message: '缺少 query 字段' }] }, 400)
      }

      const rootValue = buildRootValue()
      const result = await graphql({
        schema,
        source: query,
        rootValue,
        variableValues: variables,
        operationName,
        // 格式化错误：添加 error code 到 extensions（GraphQL 标准方式）
        fieldResolver: undefined,
      })

      // 为 GraphQL 错误添加 extensions.error code（与 REST 的 error 字段语义一致）
      if (result.errors?.length) {
        result.errors = result.errors.map((e) => {
          const appErr = e.originalError
          const extensions: Record<string, unknown> = {
            ...(e.extensions || {}),
          }
          if (appErr && 'errorCode' in appErr) {
            extensions.error = (appErr as Record<string, unknown>).errorCode
          } else {
            extensions.error = 'INTERNAL_ERROR'
          }
          return { ...e, extensions }
        })
      }

      if (result.errors?.length) {
        logger.warn(`[GraphQL] 查询错误: ${result.errors.map((e) => e.message).join(', ')}`)
      }

      return c.json(result)
    } catch (err: unknown) {
      if (err instanceof SyntaxError) {
        return c.json({ errors: [{ message: '请求体不是有效 JSON' }] }, 400)
      }
      logger.error('[GraphQL] 服务端错误:', err)
      return c.json({ errors: [{ message: '服务器内部错误' }] }, 500)
    } finally {
      _loaders = null
    }
  })
  .get('/', (c) => {
    if (process.env.NODE_ENV === 'production') {
      return c.json({ message: 'GraphQL Playground 仅在开发环境可用' }, 404)
    }
    return c.html(`<!DOCTYPE html>
<html><head><title>DotCMS GraphQL</title>
<style>body{font-family:system-ui;max-width:800px;margin:2rem auto;padding:0 1rem}pre{background:#f5f5f5;padding:1rem;border-radius:8px;overflow-x:auto}code{color:#e83e8c}h2{color:#333}a{color:#0969da}</style>
</head><body>
<h2>DotCMS GraphQL API</h2>
<p>Endpoint: <code>POST /api/graphql</code></p>
<h3>示例查询</h3>
<pre>{
  articles(page: 1, pageSize: 5) {
    items { id title slug category { name } author { nickname } tags { name } }
    pagination { total totalPages }
  }
}</pre>
<h3>Dashboard 统计</h3>
<pre>{
  dashboardOverview { articles members products inquiries comments views todayArticles todayMembers todayViews }
}</pre>
<h3>分类树</h3>
<pre>{
  categoryTree(type: "article") {
    id name slug articleCount
    children { id name slug articleCount }
  }
}</pre>
<h3>评论（含回复）</h3>
<pre>{
  comments(articleId: "xxx", page: 1, pageSize: 10) {
    items { id nickname content createdAt replies { id nickname content } }
    pagination { total }
  }
}</pre>
</body></html>`)
  })
