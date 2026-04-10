/**
 * 轻量级依赖注入容器 v2
 *
 * 特性：
 *   - 单例 / 瞬态 / 作用域（per-request）生命周期
 *   - 懒加载单例（注册时不创建，首次 resolve 才实例化）
 *   - 父子容器继承（子容器可覆盖父容器的注册）
 *   - 循环依赖检测（带依赖链路输出）
 *   - 测试友好：reset()、child() 隔离
 */

type Factory<T = unknown> = (container: Container) => T
type Token = string | symbol | (new (...args: unknown[]) => unknown)

/** 生命周期枚举 */
export const enum Lifecycle {
  /** 全局单例 — 进程内只有一个实例 */
  Singleton = 'singleton',
  /** 瞬态 — 每次 resolve 创建新实例 */
  Transient = 'transient',
  /** 作用域 — 同一作用域（请求）内复用，不同作用域隔离 */
  Scoped = 'scoped',
}

interface Registration<T = unknown> {
  factory: Factory<T>
  lifecycle: Lifecycle
  /** 单例缓存（仅 Singleton 有效） */
  instance?: T
  /** 是否延迟创建（首次 resolve 才调用 factory） */
  lazy: boolean
}

export class Container {
  private registrations = new Map<Token, Registration>()
  private resolving = new Set<Token>()
  private parent: Container | null = null
  /** 作用域缓存 — key 为 token，value 为本作用域内已创建的实例 */
  private scopedInstances = new Map<Token, unknown>()
  /** 标记是否为作用域容器 */
  readonly isScope: boolean = false

  constructor(parent?: Container) {
    if (parent) {
      this.parent = parent
      this.isScope = true
    }
  }

  // ==================== 注册 API ====================

  /**
   * 注册为单例（首次 resolve 时创建，后续复用）
   */
  registerSingleton<T>(token: Token, factory: Factory<T>): this {
    this.registrations.set(token, { factory, lifecycle: Lifecycle.Singleton, lazy: true })
    return this
  }

  /**
   * 注册为瞬态（每次 resolve 都创建新实例）
   */
  registerTransient<T>(token: Token, factory: Factory<T>): this {
    this.registrations.set(token, { factory, lifecycle: Lifecycle.Transient, lazy: true })
    return this
  }

  /**
   * 注册为作用域级（同一作用域内复用）
   */
  registerScoped<T>(token: Token, factory: Factory<T>): this {
    this.registrations.set(token, { factory, lifecycle: Lifecycle.Scoped, lazy: true })
    return this
  }

  /**
   * 注册一个已存在的实例（强制单例）
   */
  registerInstance<T>(token: Token, instance: T): this {
    this.registrations.set(token, {
      factory: () => instance,
      lifecycle: Lifecycle.Singleton,
      instance,
      lazy: false,
    })
    return this
  }

  /**
   * 快捷方式：register() 默认为懒加载单例
   */
  register<T>(token: Token, factory: Factory<T>): this {
    return this.registerSingleton(token, factory)
  }

  /**
   * 检查是否已注册（含父容器）
   */
  has(token: Token): boolean {
    return this.registrations.has(token) || (this.parent?.has(token) ?? false)
  }

  // ==================== 解析 API ====================

  /**
   * 解析依赖 — 核心方法
   *
   * 查找顺序：本容器 → 父容器
   * 作用域容器会缓存 Scoped 实例
   */
  resolve<T>(token: Token): T {
    const reg = this.findRegistration(token)
    if (!reg) {
      throw new Error(`[Container] 未注册的依赖: ${String(token)}`)
    }

    // —— 单例：全局唯一 ——
    if (reg.lifecycle === Lifecycle.Singleton) {
      if (reg.instance !== undefined) {
        return reg.instance as T
      }
      const instance = this.createInstance<T>(token, reg)
      reg.instance = instance
      return instance
    }

    // —— 瞬态：每次新建 ——
    if (reg.lifecycle === Lifecycle.Transient) {
      return this.createInstance<T>(token, reg)
    }

    // —— 作用域：同作用域复用 ——
    if (reg.lifecycle === Lifecycle.Scoped) {
      if (this.scopedInstances.has(token)) {
        return this.scopedInstances.get(token) as T
      }
      const instance = this.createInstance<T>(token, reg)
      this.scopedInstances.set(token, instance)
      return instance
    }

    // 理论上不会到达这里
    throw new Error(`[Container] 未知生命周期: ${reg.lifecycle}`)
  }

  /**
   * 尝试解析，未注册返回 undefined
   */
  resolveOptional<T>(token: Token): T | undefined {
    try {
      return this.resolve<T>(token)
    } catch {
      return undefined
    }
  }

  // ==================== 作用域 API ====================

  /**
   * 创建子容器（作用域）— 继承父容器注册，可覆盖
   *
   * 典型用法：每个 HTTP 请求创建一个 scope，
   * 请求结束后丢弃 scope，作用域内的实例自动释放。
   */
  createScope(): Container {
    return new Container(this)
  }

  /**
   * 清除本作用域的缓存实例（不清除父容器）
   */
  clearScope(): void {
    this.scopedInstances.clear()
  }

  // ==================== 管理 API ====================

  /**
   * 清除所有注册（仅限本容器，不影响父容器）— 主要用于测试
   */
  reset(): void {
    this.registrations.clear()
    this.resolving.clear()
    this.scopedInstances.clear()
  }

  /**
   * 获取已注册的 token 列表（调试用）
   */
  getRegisteredTokens(): Token[] {
    const tokens = Array.from(this.registrations.keys())
    if (this.parent) {
      tokens.push(...this.parent.getRegisteredTokens())
    }
    return [...new Set(tokens)]
  }

  // ==================== 内部实现 ====================

  /**
   * 查找注册（本容器 → 父容器链）
   */
  private findRegistration(token: Token): Registration | undefined {
    if (this.registrations.has(token)) {
      return this.registrations.get(token)
    }
    if (this.parent) {
      return this.parent.findRegistration(token)
    }
    return undefined
  }

  /**
   * 创建实例 + 循环依赖检测
   */
  private createInstance<T>(token: Token, reg: Registration): T {
    // 循环依赖检测
    if (this.resolving.has(token)) {
      const chain = Array.from(this.resolving).map(String).join(' → ')
      throw new Error(`[Container] 循环依赖: ${chain} → ${String(token)}`)
    }

    this.resolving.add(token)
    try {
      return reg.factory(this) as T
    } finally {
      this.resolving.delete(token)
    }
  }
}

/** 全局根容器 — 进程级单例注册 */
export const container = new Container()
