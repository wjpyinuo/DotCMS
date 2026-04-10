/**
 * 插件 VM 沙箱 — 安全执行插件代码
 *
 * 基于 node:vm createContext 的真正沙箱隔离：
 * - 白名单模块策略（path/crypto/url/util/events/buffer/querystring）
 * - 超时控制（默认 5s）
 * - 拦截 child_process/fs/net/http/os/cluster 等危险模块
 * - 受限 console（输出带插件标识）
 * - setTimeout 上限 30 秒
 */
import vm from 'node:vm'
import path from 'node:path'
import { logger } from '../utils/logger'

export interface SandboxOptions {
  /** 执行超时 (ms) */
  timeout?: number
  /** 允许的内置模块（追加） */
  extraModules?: Record<string, unknown>
}

const DEFAULT_TIMEOUT = 5000

/** 沙箱白名单模块 */
const SAFE_MODULES: Record<string, unknown> = {
  'node:path': require('node:path'),
  'node:crypto': require('node:crypto'),
  'node:url': require('node:url'),
  'node:util': require('node:util'),
  'node:events': require('node:events'),
  'node:buffer': require('node:buffer'),
  'node:querystring': require('node:querystring'),
}
// 不暴露: child_process, fs, net, http, os, cluster, vm, dgram

/**
 * 创建安全的 VM 沙箱上下文
 */
export function createSandboxContext(pluginDir: string, extraModules?: Record<string, unknown>): vm.Context {
  const modules = { ...SAFE_MODULES, ...extraModules }

  const sandboxRequire = (id: string) => {
    if (modules[id]) return modules[id]
    throw new Error(`[Sandbox] 模块 "${id}" 在沙箱中不可用（不在白名单中）`)
  }

  return vm.createContext({
    require: sandboxRequire,
    module: { exports: {} },
    exports: {},
    console: {
      log: (...args: unknown[]) => logger.info(`[Plugin:${path.basename(pluginDir)}]`, ...args),
      warn: (...args: unknown[]) => logger.warn(`[Plugin:${path.basename(pluginDir)}]`, ...args),
      error: (...args: unknown[]) => logger.error(`[Plugin:${path.basename(pluginDir)}]`, ...args),
    },
    setTimeout: (fn: Function, ms: number) => {
      if (ms > 30_000) throw new Error('[Sandbox] setTimeout 最大 30 秒')
      return setTimeout(fn, ms)
    },
    clearTimeout,
    Promise,
    JSON,
    Math,
    Date,
    Array, Object, String, Number, Boolean, RegExp, Error, Map, Set,
    // 不暴露: process, global, globalThis, __dirname, __filename, Buffer
  })
}

/**
 * 在 VM 沙箱中执行插件代码
 * @returns module.exports 的值
 */
export function executeInSandbox(code: string, pluginDir: string, opts: SandboxOptions = {}): unknown {
  const timeout = opts.timeout ?? DEFAULT_TIMEOUT
  const ctx = createSandboxContext(pluginDir, opts.extraModules)
  const script = new vm.Script(code, { filename: path.join(pluginDir, 'index.js') })
  script.runInContext(ctx, { timeout })

  const mod = (ctx as Record<string, unknown>).module as Record<string, unknown> | undefined
  const exports = mod?.exports as Record<string, unknown> | undefined
  const raw = exports || ((ctx as Record<string, unknown>).exports as Record<string, unknown>) || {}
  return (raw.default as unknown) || raw
}
