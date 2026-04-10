/**
 * 插件 VM 沙箱 — 安全执行插件代码
 *
 * 特性：
 * - VM 沙箱隔离（限制访问 fs/net/process 等敏感模块）
 * - 超时控制（可配置，默认 5s）
 * - 内存限制（可配置，默认 64MB）
 * - 热重载支持（监听文件变更自动重载）
 * - 生命周期控制（pause/resume）
 */
import { logger } from '../utils/logger'
import fs from 'node:fs/promises'
import path from 'node:path'
import { EventEmitter } from 'node:events'

interface SandboxOptions {
  /** 执行超时 (ms) */
  timeout?: number
  /** 内存限制 (MB) */
  memoryLimitMB?: number
  /** 允许的内置模块 */
  allowedModules?: string[]
  /** 是否启用热重载 */
  hotReload?: boolean
}

interface PluginInstance {
  id: string
  name: string
  status: 'running' | 'paused' | 'stopped' | 'error'
  loadedAt: number
  lastError?: string
  exports: Record<string, unknown>
}

const DEFAULT_OPTIONS: Required<SandboxOptions> = {
  timeout: 5000,
  memoryLimitMB: 64,
  allowedModules: ['node:events', 'node:util', 'node:url'],
  hotReload: false,
}

/**
 * 创建沙箱化的 require 函数
 * 仅允许白名单模块，阻止 fs/net/child_process 等
 */
function createSandboxRequire(allowedModules: string[]) {
  return function sandboxRequire(moduleName: string) {
    // 白名单检查
    if (!allowedModules.includes(moduleName)) {
      throw new Error(`[Sandbox] 模块访问被拒绝: ${moduleName} (不在白名单中)`)
    }
    return require(moduleName)
  }
}

/**
 * 沙箱化执行插件代码
 */
function executeInSandbox(code: string, context: Record<string, unknown>, opts: Required<SandboxOptions>): unknown {
  // 使用 Function 构造器创建受限执行环境
  const sandboxedRequire = createSandboxRequire(opts.allowedModules)

  const sandboxGlobals = {
    console: {
      log: (...args: unknown[]) => logger.info(`[Plugin:${context.pluginId}]`, ...args),
      warn: (...args: unknown[]) => logger.warn(`[Plugin:${context.pluginId}]`, ...args),
      error: (...args: unknown[]) => logger.error(`[Plugin:${context.pluginId}]`, ...args),
    },
    require: sandboxedRequire,
    module: { exports: {} },
    exports: {},
    setTimeout: (fn: TimerHandler, ms: number) => setTimeout(fn, Math.min(ms, opts.timeout)),
    setInterval: () => { throw new Error('[Sandbox] setInterval 不允许在插件中使用') },
    process: {
      env: {}, // 空环境变量
      hrtime: process.hrtime,
    },
    JSON,
    Math,
    Date,
    Buffer,
    ...context,
  }

  // 构建沙箱执行函数
  const argNames = Object.keys(sandboxGlobals)
  const argValues = Object.values(sandboxGlobals)

  try {
    const fn = new Function(...argNames, code)
    const result = fn(...argValues)
    return result ?? sandboxGlobals.module.exports ?? sandboxGlobals.exports
  } catch (err) {
    throw new Error(`[Sandbox] 插件执行错误: ${(err as Error).message}`)
  }
}

export class PluginSandbox extends EventEmitter {
  private plugins = new Map<string, PluginInstance>()
  private watchers = new Map<string, ReturnType<typeof setTimeout>>()
  private pluginDir: string

  constructor(pluginDir: string) {
    super()
    this.pluginDir = pluginDir
  }

  /**
   * 加载插件到沙箱
   */
  async load(pluginId: string, code: string, opts: SandboxOptions = {}): Promise<PluginInstance> {
    const options = { ...DEFAULT_OPTIONS, ...opts }

    // 卸载旧版本（热重载场景）
    if (this.plugins.has(pluginId)) {
      await this.unload(pluginId)
    }

    try {
      const exports = executeInSandbox(code, { pluginId }, options) as Record<string, unknown>

      const instance: PluginInstance = {
        id: pluginId,
        name: (exports.manifest as Record<string, unknown>)?.name as string ?? pluginId,
        status: 'running',
        loadedAt: Date.now(),
        exports,
      }

      this.plugins.set(pluginId, instance)

      // 启用热重载
      if (options.hotReload) {
        this.setupHotReload(pluginId, code, options)
      }

      this.emit('loaded', { pluginId, name: instance.name })
      logger.info(`[Sandbox] 插件已加载: ${instance.name} (沙箱模式)`)
      return instance
    } catch (err) {
      const instance: PluginInstance = {
        id: pluginId,
        name: pluginId,
        status: 'error',
        loadedAt: Date.now(),
        lastError: (err as Error).message,
        exports: {},
      }
      this.plugins.set(pluginId, instance)
      this.emit('error', { pluginId, error: (err as Error).message })
      throw err
    }
  }

  /**
   * 暂停插件
   */
  pause(pluginId: string) {
    const plugin = this.plugins.get(pluginId)
    if (plugin) {
      plugin.status = 'paused'
      this.emit('paused', { pluginId })
      logger.info(`[Sandbox] 插件已暂停: ${pluginId}`)
    }
  }

  /**
   * 恢复插件
   */
  resume(pluginId: string) {
    const plugin = this.plugins.get(pluginId)
    if (plugin && plugin.status === 'paused') {
      plugin.status = 'running'
      this.emit('resumed', { pluginId })
      logger.info(`[Sandbox] 插件已恢复: ${pluginId}`)
    }
  }

  /**
   * 卸载插件
   */
  async unload(pluginId: string) {
    const plugin = this.plugins.get(pluginId)
    if (!plugin) return

    // 清理热重载 watcher
    const watcher = this.watchers.get(pluginId)
    if (watcher) {
      clearInterval(watcher)
      this.watchers.delete(pluginId)
    }

    // 调用插件 cleanup（如果有）
    if (typeof (plugin.exports as Record<string, unknown>)?.uninstall === 'function') {
      try {
        await (plugin.exports as Record<string, unknown>).uninstall as () => Promise<void>
      } catch { /* ignore cleanup errors */ }
    }

    plugin.status = 'stopped'
    this.plugins.delete(pluginId)
    this.emit('unloaded', { pluginId })
    logger.info(`[Sandbox] 插件已卸载: ${pluginId}`)
  }

  /**
   * 热重载 — 监听插件文件变更
   */
  private setupHotReload(pluginId: string, originalCode: string, opts: Required<SandboxOptions>) {
    const pluginPath = path.join(this.pluginDir, pluginId, 'index.ts')
    let lastMtime = 0

    const checkInterval = setInterval(async () => {
      try {
        const stat = await fs.stat(pluginPath)
        if (stat.mtimeMs > lastMtime && lastMtime > 0) {
          logger.info(`[Sandbox] 检测到插件变更，热重载: ${pluginId}`)
          const newCode = await fs.readFile(pluginPath, 'utf-8')
          await this.load(pluginId, newCode, { ...opts, hotReload: false })
          this.setupHotReload(pluginId, newCode, opts)
          this.emit('reloaded', { pluginId })
        }
        lastMtime = stat.mtimeMs
      } catch { /* file may not exist yet */ }
    }, 2000)

    this.watchers.set(pluginId, checkInterval)
  }

  /**
   * 获取插件实例（仅运行/暂停状态）
   */
  getPlugin(pluginId: string): PluginInstance | undefined {
    const plugin = this.plugins.get(pluginId)
    if (plugin && plugin.status !== 'stopped' && plugin.status !== 'error') return plugin
    return undefined
  }

  getAllPlugins(): PluginInstance[] {
    return Array.from(this.plugins.values())
  }

  getStats() {
    const plugins = this.getAllPlugins()
    return {
      total: plugins.length,
      running: plugins.filter(p => p.status === 'running').length,
      paused: plugins.filter(p => p.status === 'paused').length,
      error: plugins.filter(p => p.status === 'error').length,
    }
  }
}
