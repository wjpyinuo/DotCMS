/**
 * OpenAPI 规范生成器 + Swagger UI
 */
import { Hono } from "hono"

const spec = {
  openapi: "3.1.0",
  info: {
    title: "DotCMS API",
    version: "4.0.6",
    description: "企业级智能建站系统 REST API",
    contact: { name: "DotCMS" },
    license: { name: "MIT" },
  },
  servers: [
    { url: "/api/v1", description: "API v1 (推荐)" },
    { url: "/api", description: "API (向后兼容)" },
  ],
  tags: [
    { name: "认证", description: "登录、注册、Token 刷新" },
    { name: "文章", description: "文章 CRUD + 搜索 + 批量操作" },
    { name: "分类", description: "分类管理（支持树形结构）" },
    { name: "标签", description: "标签管理" },
    { name: "页面", description: "静态页面管理" },
    { name: "媒体", description: "文件上传与管理" },
    { name: "评论", description: "文章评论" },
    { name: "会员", description: "会员管理" },
    { name: "仪表盘", description: "统计数据" },
    { name: "系统", description: "系统配置与健康检查" },
    { name: "客服", description: "AI 智能客服" },
    { name: "抽奖", description: "抽奖活动管理" },
    { name: "SEO", description: "SEO 与 301 重定向" },
    { name: "表单", description: "动态表单系统" },
  ],
  paths: {
    "/auth/login": {
      post: {
        summary: "用户登录",
        tags: ["认证"],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object", required: ["username", "password"], properties: { username: { type: "string", minLength: 3 }, password: { type: "string", minLength: 8 } } } } },
        },
        responses: { "200": { description: "登录成功，返回 accessToken + refreshToken" }, "401": { description: "用户名或密码错误" }, "429": { description: "请求过于频繁" } },
      },
    },
    "/auth/register": {
      post: {
        summary: "用户注册",
        tags: ["认证"],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object", required: ["username", "password", "nickname"], properties: { username: { type: "string" }, password: { type: "string" }, nickname: { type: "string" }, email: { type: "string", format: "email" }, phone: { type: "string" } } } } },
        },
        responses: { "201": { description: "注册成功" }, "409": { description: "用户名或邮箱已存在" } },
      },
    },
    "/auth/logout": { post: { summary: "退出登录", tags: ["认证"], responses: { "200": { description: "已退出" } } } },
    "/auth/refresh": { post: { summary: "刷新 Token", tags: ["认证"], responses: { "200": { description: "刷新成功" } } } },
    "/auth/me": { get: { summary: "获取当前用户信息", tags: ["认证"], security: [{ bearerAuth: [] }], responses: { "200": { description: "用户信息" }, "401": { description: "未认证" } } } },
    "/articles": {
      get: {
        summary: "文章列表",
        tags: ["文章"],
        parameters: [
          { name: "page", in: "query", schema: { type: "integer", default: 1 } },
          { name: "pageSize", in: "query", schema: { type: "integer", default: 20 } },
          { name: "categoryId", in: "query", schema: { type: "string" } },
          { name: "keyword", in: "query", schema: { type: "string" } },
          { name: "status", in: "query", schema: { type: "integer" } },
        ],
        responses: { "200": { description: "分页文章列表" } },
      },
      post: {
        summary: "创建文章",
        tags: ["文章"],
        security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["title", "content"], properties: { title: { type: "string" }, content: { type: "string" }, categoryId: { type: "string" }, excerpt: { type: "string" }, cover: { type: "string" }, status: { type: "integer" }, tagIds: { type: "array", items: { type: "string" } } } } } } },
        responses: { "201": { description: "创建成功" }, "401": { description: "未认证" }, "403": { description: "无权限" } },
      },
    },
    "/articles/{id}": {
      get: { summary: "文章详情", tags: ["文章"], parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "文章详情" }, "404": { description: "文章不存在" } } },
      put: { summary: "更新文章", tags: ["文章"], security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "更新成功" } } },
      delete: { summary: "删除文章（软删除）", tags: ["文章"], security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "删除成功" } } },
    },
    "/categories": { get: { summary: "分类列表", tags: ["分类"], responses: { "200": { description: "分类列表" } } }, post: { summary: "创建分类", tags: ["分类"], security: [{ bearerAuth: [] }], responses: { "201": { description: "创建成功" } } } },
    "/pages": { get: { summary: "页面列表", tags: ["页面"], responses: { "200": { description: "页面列表" } } }, post: { summary: "创建页面", tags: ["页面"], security: [{ bearerAuth: [] }], responses: { "201": { description: "创建成功" } } } },
    "/media/upload": { post: { summary: "上传文件", tags: ["媒体"], security: [{ bearerAuth: [] }], requestBody: { content: { "multipart/form-data": { schema: { type: "object", properties: { file: { type: "string", format: "binary" } } } } } }, responses: { "201": { description: "上传成功" } } } },
    "/dashboard/overview": { get: { summary: "仪表盘统计", tags: ["仪表盘"], security: [{ bearerAuth: [] }], responses: { "200": { description: "统计数据" } } } },
    "/health": { get: { summary: "健康检查", tags: ["系统"], responses: { "200": { description: "服务正常" } } } },
    "/customer-service/chat": { post: { summary: "AI 客服对话", tags: ["客服"], requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { message: { type: "string" }, sessionId: { type: "string" } } } } } }, responses: { "200": { description: "AI 回复" } } } },
    "/lottery/activities": { get: { summary: "抽奖活动列表", tags: ["抽奖"], responses: { "200": { description: "活动列表" } } } },
    "/seo/redirects": { get: { summary: "301 重定向列表", tags: ["SEO"], security: [{ bearerAuth: [] }], responses: { "200": { description: "重定向列表" } } } },
    "/forms": { get: { summary: "表单列表", tags: ["表单"], responses: { "200": { description: "表单列表" } } } },
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT", description: "在 Authorization header 中携带 Bearer token" },
    },
    schemas: {
      Error: { type: "object", properties: { code: { type: "integer" }, message: { type: "string" } } },
      Pagination: { type: "object", properties: { page: { type: "integer" }, pageSize: { type: "integer" }, total: { type: "integer" }, totalPages: { type: "integer" } } },
    },
  },
}

export function getOpenApiSpec() { return spec }

/**
 * Swagger UI HTML（使用 CDN 加载，无需 npm 依赖）
 */
const swaggerHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>DotCMS API Documentation</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css">
  <style>
    body { margin: 0; }
    .topbar { display: none; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    SwaggerUIBundle({
      url: "/api/openapi.json",
      dom_id: "#swagger-ui",
      deepLinking: true,
      presets: [SwaggerUIBundle.presets.apis, SwaggerUIBundle.SwaggerUIStandalonePreset],
      layout: "BaseLayout",
    })
  </script>
</body>
</html>`

export function openapiRoutes() {
  return new Hono()
    .get("/openapi.json", (c) => c.json(spec))
    .get("/docs", (c) => c.html(swaggerHtml))
}

