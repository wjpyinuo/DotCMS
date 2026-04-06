// utils/response.d.ts — 给 .js 响应模块提供类型

export function success<T = unknown>(data?: T | null, message?: string): { code: number; message: string; data: T | null };
export function paginate<T = unknown>(list: T[], total: number, page?: number, pageSize?: number): { code: number; message: string; data: { list: T[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } } };
export function errorResponse(message?: string, code?: string, statusCode?: number, details?: unknown): { code: number; message: string; data: null };
export function listResponse<T = unknown>(list: T[], message?: string): { code: number; message: string; data: T[] };
