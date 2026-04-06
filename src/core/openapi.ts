/**
 * Qidot CMS — OpenAPI 3.1 规范自动生成
 * 
 * 基于路由注册信息自动生成 Swagger 文档
 * 支持：JWT Bearer 认证、分页、错误响应标准格式
 */

import type { OpenAPISpec, SchemaObject } from '../types/index';

const spec: OpenAPISpec = {
  openapi: '3.1.0',
  info: {
    title: 'Qidot WebBuilder CMS API',
    version: '2.1.0',
    description: '企业级智能建站系统 RESTful API\n\n' +
      '## 认证\n大部分接口需要 JWT Bearer Token。\n' +
      '通过 `POST /api/auth/login` 获取 Token。\n\n' +
      '## 分页\n列表接口支持 `page`、`pageSize`、`sortBy`、`sortOrder` 参数。\n\n' +
      '## 响应格式\n所有接口返回统一格式：`{ code, message, data }`',
  },
  servers: [
    { url: 'http://localhost:3000', description: '本地开发' },
    { url: '{productionUrl}', description: '生产环境' },
  ],
  paths: {},
  components: {
    schemas: buildSchemas(),
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'JWT Token，通过 /api/auth/login 获取',
      },
    },
  },
};

function buildSchemas(): Record<string, SchemaObject> {
  return {
    ApiResponse: {
      type: 'object',
      properties: {
        code: { type: 'integer', description: 'HTTP 状态码' },
        message: { type: 'string', description: '响应消息' },
        data: { description: '响应数据' },
      },
      required: ['code', 'message'],
    },
    PaginatedResponse: {
      type: 'object',
      properties: {
        code: { type: 'integer' },
        message: { type: 'string' },
        data: {
          type: 'object',
          properties: {
            items: { type: 'array', items: {} },
            total: { type: 'integer' },
            page: { type: 'integer' },
            pageSize: { type: 'integer' },
            totalPages: { type: 'integer' },
          },
        },
      },
    },
    Article: {
      type: 'object',
      properties: {
        id: { type: 'string', format: 'uuid' },
        title: { type: 'string', example: '文章标题' },
        slug: { type: 'string', example: 'article-title' },
        excerpt: { type: 'string' },
        content: { type: 'string' },
        cover: { type: 'string', format: 'uri' },
        status: { type: 'integer', description: '0=草稿 1=已发布 2=归档' },
        categoryId: { type: 'string', format: 'uuid' },
        authorId: { type: 'string', format: 'uuid' },
        viewCount: { type: 'integer' },
        isTop: { type: 'boolean' },
        isRecommend: { type: 'boolean' },
        seoTitle: { type: 'string' },
        seoKeywords: { type: 'string' },
        seoDesc: { type: 'string' },
        createdAt: { type: 'string', format: 'date-time' },
        updatedAt: { type: 'string', format: 'date-time' },
      },
    },
    ArticleRevision: {
      type: 'object',
      properties: {
        id: { type: 'string', format: 'uuid' },
        articleId: { type: 'string', format: 'uuid' },
        version: { type: 'integer' },
        title: { type: 'string' },
        content: { type: 'string' },
        changeNote: { type: 'string' },
        authorId: { type: 'string', format: 'uuid' },
        createdAt: { type: 'string', format: 'date-time' },
      },
    },
    User: {
      type: 'object',
      properties: {
        id: { type: 'string', format: 'uuid' },
        username: { type: 'string' },
        email: { type: 'string', format: 'email' },
        nickname: { type: 'string' },
        avatar: { type: 'string', format: 'uri' },
        phone: { type: 'string' },
        role: { type: 'string' },
        level: { type: 'integer' },
        points: { type: 'integer' },
        createdAt: { type: 'string', format: 'date-time' },
      },
    },
    Category: {
      type: 'object',
      properties: {
        id: { type: 'string', format: 'uuid' },
        name: { type: 'string' },
        slug: { type: 'string' },
        parentId: { type: 'string', format: 'uuid', nullable: true },
        sortOrder: { type: 'integer' },
      },
    },
    Error: {
      type: 'object',
      properties: {
        code: { type: 'integer', example: 400 },
        message: { type: 'string', example: '请求参数错误' },
        data: { nullable: true },
      },
    },
  };
}

// ================================================================
// 路由注册辅助
// ================================================================

interface RouteDoc {
  method: 'get' | 'post' | 'put' | 'delete' | 'patch';
  path: string;
  summary: string;
  description?: string;
  tags?: string[];
  auth?: boolean;
  requestBody?: SchemaObject;
  parameters?: Array<{ name: string; in: 'query' | 'path'; required?: boolean; schema: SchemaObject; description?: string }>;
  responseSchema?: string; // 指向 components.schemas 的 key
}

/**
 * 注册 API 文档
 */
export function addApiDoc(doc: RouteDoc): void {
  const pathKey = doc.path.replace(/:(\w+)/g, '{$1}');

  if (!spec.paths[pathKey]) {
    spec.paths[pathKey] = {};
  }

  const operation: Record<string, unknown> = {
    summary: doc.summary,
    tags: doc.tags ?? [doc.path.split('/')[2] ?? 'general'],
    responses: {
      '200': {
        description: '成功',
        content: {
          'application/json': {
            schema: doc.responseSchema
              ? { $ref: `#/components/schemas/${doc.responseSchema}` }
              : { $ref: '#/components/schemas/ApiResponse' },
          },
        },
      },
      '400': { description: '请求错误', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
      '401': { description: '未认证', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
      '403': { description: '无权限', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
      '404': { description: '资源不存在', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
    },
  };

  if (doc.auth) {
    operation.security = [{ BearerAuth: [] }];
  }

  if (doc.description) {
    operation.description = doc.description;
  }

  if (doc.parameters) {
    operation.parameters = doc.parameters.map(p => ({
      name: p.name,
      in: p.in,
      required: p.required ?? false,
      schema: p.schema,
      description: p.description,
    }));
  }

  if (doc.requestBody) {
    operation.requestBody = {
      required: true,
      content: { 'application/json': { schema: doc.requestBody } },
    };
  }

  (spec.paths[pathKey] as Record<string, unknown>)[doc.method] = operation;
}

/**
 * 获取完整 OpenAPI 规范
 */
export function getSpec(): OpenAPISpec {
  return structuredClone(spec);
}

/**
 * 批量注册常用 API 文档
 */
export function registerDefaultDocs(): void {
  // === 认证 ===
  addApiDoc({
    method: 'post', path: '/api/auth/login',
    summary: '用户登录', tags: ['认证'],
    description: '通过用户名/邮箱和密码登录，返回 JWT Token',
    requestBody: {
      type: 'object',
      properties: {
        username: { type: 'string', example: 'admin' },
        password: { type: 'string', example: 'admin123' },
      },
      required: ['username', 'password'],
    },
  });

  addApiDoc({
    method: 'post', path: '/api/auth/register',
    summary: '用户注册', tags: ['认证'],
    requestBody: {
      type: 'object',
      properties: {
        username: { type: 'string' },
        email: { type: 'string', format: 'email' },
        password: { type: 'string' },
        nickname: { type: 'string' },
      },
      required: ['username', 'email', 'password'],
    },
  });

  addApiDoc({
    method: 'get', path: '/api/auth/me',
    summary: '获取当前用户信息', tags: ['认证'], auth: true,
  });

  // === 文章 ===
  addApiDoc({
    method: 'get', path: '/api/articles',
    summary: '获取文章列表', tags: ['文章'], auth: true,
    parameters: [
      { name: 'page', in: 'query', schema: { type: 'integer' }, description: '页码' },
      { name: 'pageSize', in: 'query', schema: { type: 'integer' }, description: '每页数量' },
      { name: 'status', in: 'query', schema: { type: 'integer' }, description: '状态筛选' },
      { name: 'categoryId', in: 'query', schema: { type: 'string' }, description: '分类筛选' },
    ],
    responseSchema: 'PaginatedResponse',
  });

  addApiDoc({
    method: 'post', path: '/api/articles',
    summary: '创建文章', tags: ['文章'], auth: true,
    requestBody: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        slug: { type: 'string' },
        content: { type: 'string' },
        excerpt: { type: 'string' },
        cover: { type: 'string' },
        categoryId: { type: 'string' },
        status: { type: 'integer' },
        seoTitle: { type: 'string' },
        seoKeywords: { type: 'string' },
        seoDesc: { type: 'string' },
      },
      required: ['title'],
    },
  });

  // === 版本控制 ===
  addApiDoc({
    method: 'get', path: '/api/articles/{id}/revisions',
    summary: '获取文章修订历史', tags: ['文章版本'], auth: true,
    parameters: [
      { name: 'id', in: 'path', required: true, schema: { type: 'string' }, description: '文章 ID' },
    ],
  });

  addApiDoc({
    method: 'post', path: '/api/articles/{id}/revisions/{version}/restore',
    summary: '回滚到指定版本', tags: ['文章版本'], auth: true,
    description: '将文章内容恢复到指定的历史版本',
    parameters: [
      { name: 'id', in: 'path', required: true, schema: { type: 'string' }, description: '文章 ID' },
      { name: 'version', in: 'path', required: true, schema: { type: 'integer' }, description: '版本号' },
    ],
  });

  // === 分类 ===
  addApiDoc({
    method: 'get', path: '/api/categories',
    summary: '获取分类树', tags: ['分类'],
  });

  // === 分页参数 ===
  addApiDoc({
    method: 'get', path: '/api/pages',
    summary: '获取页面列表', tags: ['页面'], auth: true,
    parameters: [
      { name: 'page', in: 'query', schema: { type: 'integer' } },
      { name: 'pageSize', in: 'query', schema: { type: 'integer' } },
    ],
  });

  // === CSRF ===
  addApiDoc({
    method: 'get', path: '/api/csrf-token',
    summary: '获取 CSRF 令牌', tags: ['安全'],
    description: '获取当前会话的 CSRF 令牌，用于后续 POST/PUT/DELETE 请求的安全验证',
  });

  // === 会员 ===
  addApiDoc({
    method: 'get', path: '/api/member/dashboard',
    summary: '会员仪表盘', tags: ['会员'], auth: true,
    description: '获取当前用户的会员概览：积分、等级、收藏数、消息数',
  });

  addApiDoc({
    method: 'post', path: '/api/member/checkin',
    summary: '每日签到', tags: ['会员'], auth: true,
  });

  // === 配置 ===
  addApiDoc({
    method: 'get', path: '/api/config',
    summary: '获取系统配置', tags: ['系统'], auth: true,
  });

  // === OpenAPI 自身 ===
  addApiDoc({
    method: 'get', path: '/api/openapi.json',
    summary: '获取 OpenAPI 规范', tags: ['文档'],
    description: '返回本系统的 OpenAPI 3.1 规范 JSON',
  });
}

export { spec };
