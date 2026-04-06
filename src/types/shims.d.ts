// 声明现有 JS 模块（渐进式迁移用）
declare module '../database/prisma/client.js' {
  import { PrismaClient } from '@prisma/client';
  const prisma: PrismaClient;
  export default prisma;
}
declare module '../../database/prisma/client.js' {
  import { PrismaClient } from '@prisma/client';
  const prisma: PrismaClient;
  export default prisma;
}
declare module '../utils/logger.js' {
  export const logger: import('winston').Logger;
  export function createModuleLogger(name: string): import('winston').Logger;
}
declare module '../../utils/logger.js' {
  export const logger: import('winston').Logger;
  export function createModuleLogger(name: string): import('winston').Logger;
}
declare module '../utils/response.js' {
  export function success<T>(res: import('express').Response, data: T, message?: string, code?: number): void;
  export function paginate<T>(res: import('express').Response, items: T[], total: number, page: number, pageSize: number, message?: string): void;
  export function list<T>(res: import('express').Response, items: T[], message?: string): void;
  export function created<T>(res: import('express').Response, data: T, message?: string): void;
  export function noContent(res: import('express').Response): void;
  export function error(res: import('express').Response, statusCode: number, message: string, data?: unknown): void;
  export const response: { success: typeof success; paginate: typeof paginate; list: typeof list; created: typeof created; noContent: typeof noContent; error: typeof error };
}
declare module '../../utils/response.js' {
  export * from '../utils/response';
}
declare module '../core/app-error.js' {
  export class AppError extends Error {
    readonly code: string;
    readonly statusCode: number;
    readonly data: unknown;
    constructor(message: string, statusCode?: number, code?: string, data?: unknown);
    static badRequest(message?: string, data?: unknown): AppError;
    static unauthorized(message?: string): AppError;
    static forbidden(message?: string): AppError;
    static notFound(message?: string): AppError;
    static conflict(message?: string, data?: unknown): AppError;
    static tooManyRequests(message?: string): AppError;
    static internal(message?: string): AppError;
    static business(code: string, message: string, data?: unknown): AppError;
    static weakPassword(): AppError;
    static usernameTaken(username: string): AppError;
    static emailTaken(email: string): AppError;
    static loginLocked(minutes?: number): AppError;
    static tokenExpired(): AppError;
    static csrfInvalid(): AppError;
  }
}
declare module '../../core/app-error.js' {
  export * from '../core/app-error';
}
declare module '../core/events.js' {
  export const eventBus: import('../../types/index.js').EventBus;
  export const hooks: { register<T>(event: string, pluginId: string, handler: import('../../types/index.js').HookHandler<T>, priority?: number): string; trigger<T>(event: string, data: T, ctx?: Partial<import('../../types/index.js').HookContext>): Promise<T>; getAllHooks(): Record<string, Array<{ pluginId: string; priority: number }>>; unregister(event: string, hookId: string): void; };
  export const HookEvents: Record<string, string>;
  export type HookEventName = string;
}
declare module '../../core/events.js' {
  export * from '../core/events';
}
declare module '../../types/index.js' {
  export * from './index';
}
