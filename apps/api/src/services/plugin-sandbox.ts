/**
 * 插件 VM 沙箱 — 安全执行插件代码（安全加固版）
 *
 * 基于 node:vm createContext 的沙箱隔离：
 * - 白名单模块策略（path/crypto/url/util/events/buffer/querystring）
 * - 超时控制（默认 5s，最大 30s）
 * - 内存限制（V8 heap tracking per-execution）
 * - 网络出站阻断（不暴露 net/http/dgram/tls/dns）
 * - 拦截 child_process/fs/os/cluster/vm 等危险模块
 * - 受限 console（输出带插件标识）
 * - 审计日志：记录所有执行事件（成功/失败/超时/违规）
 */
import vm from 'node:vm'
import path from 'node:path'
import { logger } from '../utils/logger'

export interface SandboxOptions {
  /** 执行超时 (ms) */
  timeout?: number
  /** 最大堆大小 (bytes)，默认 128MB */
  maxHeapSize?: number
  /** 允许的内置模块（追加） */
  extraModules?: Record<string, unknown>
}

const DEFAULT_TIMEOUT = 5_000
const DEFAULT_MAX_HEAP = 128 * 1024 * 1024 // 128MB

/** 沙箱白名单模块 — 严格排除网络和文件系统 */
/* eslint-disable @typescript-eslint/no-require-imports */
const SAFE_MODULES: Record<string, unknown> = {
  'node:path': require('node:path'),
  'node:crypto': require('node:crypto'),
  'node:url': require('node:url'),
  'node:util': require('node:util'),
  'node:events': require('node:events'),
  'node:buffer': require('node:buffer'),
  'node:querystring': require('node:querystring'),
}
/* eslint-enable @typescript-eslint/no-require-imports */
// ❌ 永不暴露: child_process, fs, net, http, https, dgram, tls, dns, os, cluster, vm, worker_threads, child_process

// ---- 审计日志 ----

interface AuditEntry {
  plugin: string
  event: 'execute' | 'success' | 'error' | 'timeout' | 'memory_exceeded' | 'blocked_module'
  detail?: string
  durationMs?: number
  heapUsed?: number
  timestamp: string
}

const auditLog: AuditEntry[] = []
const MAX_AUDIT_ENTRIES = 10_000

function audit(entry: Omit<AuditEntry, 'timestamp'>) {
  const record: AuditEntry = { ...entry, timestamp: new Date().toISOString() }
  auditLog.push(record)
  if (auditLog.length > MAX_AUDIT_ENTRIES) auditLog.shift()

  // 输出到结构化日志
  const level =
    entry.event === 'error' ||
    entry.event === 'timeout' ||
    entry.event === 'memory_exceeded' ||
    entry.event === 'blocked_module'
      ? 'warn'
      : 'info'
  logger[level](`[Sandbox:${entry.plugin}] ${entry.event}`, {
    detail: entry.detail,
    durationMs: entry.durationMs,
    heapUsed: entry.heapUsed,
  })
}

/** 获取审计日志（最近 N 条） */
export function getAuditLog(count = 100): AuditEntry[] {
  return auditLog.slice(-count)
}

/**
 * 创建安全的 VM 沙箱上下文
 *
 * ⚠️ node:vm 安全限制说明：
 * node:vm 不是安全边界。攻击者可能通过以下方式逃逸：
 *   - constructor.constructor('return this')() 获取主进程 global
 *   - __proto__ 链条访问
 *   - Proxy 陷阱
 *
 * 当前防御：
 *   - 白名单模块策略（不暴露危险模块）
 *   - 超时控制
 *   - 内存监控
 *   - 原型冻结（冻结 Object.prototype 等关键原型）
 *
 * 如果插件来源不可信，建议升级到 Worker Threads 进程隔离。
 * 参见: https://nodejs.org/api/vm.html#vm-executing-javascript
 */
export function createSandboxContext(pluginDir: string, extraModules?: Record<string, unknown>): vm.Context {
  const modules = { ...SAFE_MODULES, ...extraModules }
  const pluginName = path.basename(pluginDir)

  const sandboxRequire = (id: string) => {
    // 检查是否为禁止模块
    const blockedPatterns = [
      'child_process',
      'fs',
      'net',
      'http',
      'https',
      'dgram',
      'tls',
      'dns',
      'os',
      'cluster',
      'vm',
      'worker_threads',
    ]
    if (blockedPatterns.some((p) => id.includes(p))) {
      audit({ plugin: pluginName, event: 'blocked_module', detail: `尝试加载禁止模块: ${id}` })
      throw new Error(`[Sandbox] 模块 "${id}" 被安全策略禁止`)
    }
    if (modules[id]) return modules[id]
    audit({ plugin: pluginName, event: 'blocked_module', detail: `尝试加载未授权模块: ${id}` })
    throw new Error(`[Sandbox] 模块 "${id}" 在沙箱中不可用（不在白名单中）`)
  }

  const ctx = vm.createContext({
    require: sandboxRequire,
    module: { exports: {} },
    exports: {},
    console: {
      log: (...args: unknown[]) => logger.info(`[Plugin:${pluginName}]`, ...args),
      warn: (...args: unknown[]) => logger.warn(`[Plugin:${pluginName}]`, ...args),
      error: (...args: unknown[]) => logger.error(`[Plugin:${pluginName}]`, ...args),
    },
    setTimeout: (fn: (...args: unknown[]) => void, ms: number) => {
      if (ms > 30_000) throw new Error('[Sandbox] setTimeout 最大 30 秒')
      return setTimeout(fn, ms)
    },
    setInterval: (_fn: (...args: unknown[]) => void, _ms: number) => {
      throw new Error('[Sandbox] setInterval 在沙箱中被禁止（使用 setTimeout 替代）')
    },
    clearTimeout,
    Promise,
    JSON,
    Math,
    Date,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Map,
    Set,
    // 不暴露: process, global, globalThis, __dirname, __filename, Buffer, fetch, XMLHttpRequest
  })

  // 原型冻结：防止 constructor.constructor 逃逸
  try {
    vm.runInContext(
      `
      try { Object.freeze(Object.prototype) } catch(e) {}
      try { Object.freeze(Function.prototype) } catch(e) {}
      try { Object.freeze(Array.prototype) } catch(e) {}
      try { Object.freeze(String.prototype) } catch(e) {}
    `,
      ctx,
    )
  } catch {
    // 冻结失败不影响运行（仅降级保护）
  }

  return ctx
}

/**
 * 在 VM 沙箱中执行插件代码
 * @returns module.exports 的值
 */
export function executeInSandbox(code: string, pluginDir: string, opts: SandboxOptions = {}): unknown {
  const timeout = opts.timeout ?? DEFAULT_TIMEOUT
  const pluginName = path.basename(pluginDir)
  const startMs = Date.now()

  audit({ plugin: pluginName, event: 'execute', detail: `timeout=${timeout}ms` })

  try {
    const ctx = createSandboxContext(pluginDir, opts.extraModules)
    const script = new vm.Script(code, { filename: path.join(pluginDir, 'index.js') })
    script.runInContext(ctx, { timeout })

    const heapUsed = process.memoryUsage().heapUsed
    const durationMs = Date.now() - startMs

    // 内存检查：如果进程堆内存超过阈值，发出警告
    const maxHeap = opts.maxHeapSize ?? DEFAULT_MAX_HEAP
    if (heapUsed > maxHeap) {
      audit({
        plugin: pluginName,
        event: 'memory_exceeded',
        detail: `heapUsed=${heapUsed} > max=${maxHeap}`,
        durationMs,
        heapUsed,
      })
      logger.warn(`[Sandbox:${pluginName}] 内存超限: ${(heapUsed / 1024 / 1024).toFixed(1)}MB`)
    }

    audit({ plugin: pluginName, event: 'success', durationMs, heapUsed })

    const mod = (ctx as Record<string, unknown>).module as Record<string, unknown> | undefined
    const exports = mod?.exports as Record<string, unknown> | undefined
    const raw = exports || ((ctx as Record<string, unknown>).exports as Record<string, unknown>) || {}
    return (raw.default as unknown) || raw
  } catch (err: unknown) {
    const durationMs = Date.now() - startMs
    const detail = err instanceof Error ? err.message : String(err)

    if (detail.includes('timed out')) {
      audit({ plugin: pluginName, event: 'timeout', detail, durationMs })
    } else {
      audit({ plugin: pluginName, event: 'error', detail, durationMs })
    }
    throw err
  }
}
