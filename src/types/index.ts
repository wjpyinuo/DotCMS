/**
 * Qidot CMS — 共享类型定义
 * 
 * 所有模块共用的接口、枚举和工具类型
 */

// ================================================================
// 基础类型
// ================================================================

/** 分页查询参数 */
export interface PaginationParams {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

/** 分页响应 */
export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** 统一 API 响应 */
export interface ApiResponse<T = unknown> {
  code: number;
  message: string;
  data: T | null;
}

/** 列表响应（别名） */
export type ListResponse<T> = ApiResponse<PaginatedResult<T>>;

// ================================================================
// 用户与权限
// ================================================================

export interface JwtPayload {
  id: string;
  username: string;
  roleId: string;
  type?: 'access' | 'refresh';
  iss?: string;
  exp?: number;
  iat?: number;
}

export type Permission =
  | 'user:create' | 'user:update' | 'user:delete' | 'user:read'
  | 'role:create' | 'role:update' | 'role:delete'
  | 'article:create' | 'article:update' | 'article:delete' | 'article:read'
  | 'category:create' | 'category:update' | 'category:delete'
  | 'page:create' | 'page:update' | 'page:delete'
  | 'tag:create' | 'tag:delete'
  | 'media:delete' | 'media:upload'
  | 'navigation:manage' | 'link:manage' | 'comment:manage' | 'comment:delete'
  | 'inquiry:manage' | 'form:manage' | 'product:manage' | 'model:manage'
  | 'config:manage' | 'seo:manage' | 'plugin:manage' | 'cs:manage'
  | 'lottery:manage' | 'log:view'
  | '*'; // 超级权限

export type AllPermissions = Permission[];

// ================================================================
// 内容状态
// ================================================================

export enum ContentStatus {
  DRAFT = 0,
  PUBLISHED = 1,
  ARCHIVED = 2,
}

export enum WorkflowStepType {
  DRAFT = 'draft',
  REVIEW = 'review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  PUBLISHED = 'published',
}

// ================================================================
// 缓存
// ================================================================

export interface CacheDriver {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;
  delete(key: string): Promise<boolean>;
  remember<T>(key: string, ttlSeconds: number, fetcher: () => Promise<T>): Promise<T>;
  keys(pattern: string): Promise<string[]>;
  flush(): Promise<void>;
  init(): Promise<void>;
  close(): Promise<void>;
  /** 获取底层驱动类型 */
  readonly driverType: 'memory' | 'redis';
}

// ================================================================
// 事件系统
// ================================================================

export type EventHandler<T = unknown> = (data: T, ctx: EventContext) => Promise<void | T>;

export interface EventContext {
  user?: JwtPayload;
  req?: { ip: string; hostname: string };
  timestamp: number;
}

export interface EventBus {
  on<T>(event: string, handler: EventHandler<T>, priority?: number): void;
  emit<T>(event: string, data: T, ctx?: Partial<EventContext>): Promise<void>;
  off(event: string, handlerId: string): void;
  getEventInfo(): Array<{ event: string; handlers: number }>;
}

// ================================================================
// 钩子系统
// ================================================================

export type HookHandler<T = unknown> = (data: T, ctx: HookContext) => Promise<T>;

export interface HookContext {
  user?: JwtPayload;
  req?: { ip: string; hostname: string };
  prisma: unknown;
  [key: string]: unknown;
}

export interface HookRegistration {
  pluginId: string;
  handler: HookHandler;
  priority: number;
  id: string;
}

// ================================================================
// 队列
// ================================================================

export interface QueueJob<T = unknown> {
  id: string;
  name: string;
  data: T;
  attempts: number;
  maxAttempts: number;
  status: 'pending' | 'running' | 'completed' | 'failed';
  error?: string;
  createdAt: Date;
  processedAt?: Date;
  completedAt?: Date;
}

export type JobProcessor<T = unknown> = (data: T) => Promise<void>;

// ================================================================
// 插件
// ================================================================

export interface PluginManifest {
  name: string;
  slug: string;
  version: string;
  description?: string;
  author?: string;
  main: string;
  hooks?: string[];
  dependencies?: string[];
}

export interface PluginContext {
  hook: <T>(event: string, pluginId: string, handler: HookHandler<T>, priority?: number) => void;
  trigger: <T>(event: string, data: T, ctx?: Partial<HookContext>) => Promise<T>;
  logger: {
    info: (message: string, ...meta: unknown[]) => void;
    warn: (message: string, ...meta: unknown[]) => void;
    error: (message: string, ...meta: unknown[]) => void;
    debug: (message: string, ...meta: unknown[]) => void;
  };
  prisma: typeof import('../database/prisma/client.js').default;
  config: {
    get: (key: string, defaultValue?: string) => Promise<string | null>;
    set: (key: string, value: string) => Promise<void>;
  };
}

// ================================================================
// OpenAPI
// ================================================================

export interface OpenAPISpec {
  openapi: string;
  info: { title: string; version: string; description?: string };
  servers?: Array<{ url: string; description?: string }>;
  paths: Record<string, Record<string, OpenAPIOperation>>;
  components?: {
    schemas?: Record<string, SchemaObject>;
    securitySchemes?: Record<string, SecuritySchemeObject>;
  };
}

export interface OpenAPIOperation {
  summary: string;
  description?: string;
  tags?: string[];
  security?: Array<Record<string, string[]>>;
  parameters?: ParameterObject[];
  requestBody?: RequestBodyObject;
  responses: Record<string, ResponseObject>;
}

export interface SchemaObject {
  type?: string;
  properties?: Record<string, SchemaObject>;
  items?: SchemaObject;
  required?: string[];
  'enum'?: unknown[];
  description?: string;
  example?: unknown;
  format?: string;
  nullable?: boolean;
  $ref?: string;
  additionalProperties?: boolean | SchemaObject;
}

export interface ParameterObject {
  name: string;
  in: 'query' | 'path' | 'header';
  required?: boolean;
  schema: SchemaObject;
  description?: string;
}

export interface RequestBodyObject {
  required?: boolean;
  content: Record<string, { schema: SchemaObject }>;
}

export interface ResponseObject {
  description: string;
  content?: Record<string, { schema: SchemaObject }>;
}

export interface SecuritySchemeObject {
  type: string;
  scheme?: string;
  bearerFormat?: string;
  description?: string;
}

// ================================================================
// 扩展 Express 类型
// ================================================================

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
      csrfToken?: string;
      locale?: string;
    }
  }
}
