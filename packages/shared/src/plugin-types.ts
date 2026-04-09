/**
 * DotCMS 插件系统类型定义
 */
import type { PrismaClient } from '@prisma/client'

/** 结构化日志接口 */
export interface PluginLogger {
  info(message: string, ...args: unknown[]): void
  warn(message: string, ...args: unknown[]): void
  error(message: string, ...args: unknown[]): void
  debug(message: string, ...args: unknown[]): void
}

/** 钩子处理器 */
export type HookHandler<T = unknown> = (data: T, ctx: PluginContext) => Promise<T> | T

/** 插件上下文 — 传递给插件 install/uninstall 的能力 */
export interface PluginContext {
  /** 注册事件钩子 */
  hook<T = unknown>(event: string, name: string, handler: HookHandler<T>, priority?: number): void
  /** 移除事件钩子 */
  unhook(event: string, name: string): void
  /** 插件配置（来自数据库 plugin.config） */
  config: Record<string, unknown>
  /** 结构化日志 */
  logger: PluginLogger
  /** Prisma 客户端 */
  prisma: PrismaClient
}

/** 插件健康状态 */
export interface PluginHealthStatus {
  healthy: boolean
  message?: string
  details?: Record<string, unknown>
}

/** 插件清单 (plugin.json) */
export interface PluginManifest {
  name: string
  version: string
  description?: string
  author?: string
  /** 最低 DotCMS 版本要求 */
  engines?: {
    dotcms?: string
  }
  /** 运行时依赖 */
  dependencies?: string[]
}

/** 插件接口 — 所有插件必须实现 */
export interface DotPlugin {
  /** 插件元信息 */
  manifest: PluginManifest
  /** 安装时调用 */
  install(ctx: PluginContext): Promise<void>
  /** 卸载时调用（可选） */
  uninstall?(ctx: PluginContext): Promise<void>
  /** 健康检查（可选） */
  health?(): Promise<PluginHealthStatus>
}
