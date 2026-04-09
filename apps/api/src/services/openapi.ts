/**
 * OpenAPI 规范生成器
 */
import { Hono } from 'hono'

const spec = {
  openapi: '3.1.0',
  info: { title: 'DotCMS API', version: '3.0.0', description: '企业级智能建站系统 REST API' },
  servers: [{ url: '/api', description: 'API 服务' }],
  paths: {
    '/auth/login': { post: { summary: '用户登录', tags: ['认证'], requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { username: { type: 'string' }, password: { type: 'string' } } } } } } } },
    '/auth/register': { post: { summary: '用户注册', tags: ['认证'] } },
    '/articles': { get: { summary: '文章列表', tags: ['文章'] }, post: { summary: '创建文章', tags: ['文章'] } },
    '/articles/{id}': { get: { summary: '文章详情', tags: ['文章'] }, put: { summary: '更新文章', tags: ['文章'] }, delete: { summary: '删除文章', tags: ['文章'] } },
    '/categories': { get: { summary: '分类列表', tags: ['分类'] }, post: { summary: '创建分类', tags: ['分类'] } },
    '/pages': { get: { summary: '页面列表', tags: ['页面'] }, post: { summary: '创建页面', tags: ['页面'] } },
    '/media/upload': { post: { summary: '上传文件', tags: ['媒体'] } },
    '/dashboard/overview': { get: { summary: '仪表盘统计', tags: ['仪表盘'] } },
    '/health': { get: { summary: '健康检查', tags: ['系统'] } },
  },
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
  },
}

export function getOpenApiSpec() { return spec }

export function openapiRoutes() {
  return new Hono()
    .get('/openapi.json', (c) => c.json(spec))
}
