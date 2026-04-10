/**
 * 轻量级依赖注入容器
 *
 * 基于构造函数 Token 的 IoC 容器，无需装饰器、无反射。
 * 支持单例/瞬态、延迟解析、循环依赖检测。
 *
 * 用法：
 *   container.register(PrismaService, () => new PrismaService())
 *   container.register(ArticleService, (c) => new ArticleService(c.resolve(PrismaService)))
 *   const articleService = container.resolve(ArticleService)
 */

type Factory<T = unknown> = (container: Container) => T
type Token = string | symbol | (new (...args: unknown[]) => unknown)

interface Registration<T = unknown> {
  factory: Factory<T>
  singleton: boolean
  instance?: T
}

class Container {
  private registrations = new Map<Token, Registration>()
  private resolving = new Set<Token>()

  /**
   * 注册为单例（首次 resolve 时创建，后续复用）
   */
  registerSingleton<T>(token: Token, factory: Factory<T>): this {
    this.registrations.set(token, { factory, singleton: true })
    return this
  }

  /**
   * 注册为瞬态（每次 resolve 都创建新实例）
   */
  registerTransient<T>(token: Token, factory: Factory<T>): this {
    this.registrations.set(token, { factory, singleton: false })
    return this
  }

  /**
   * 注册一个已存在的实例
   */
  registerInstance<T>(token: Token, instance: T): this {
    this.registrations.set(token, { factory: () => instance, singleton: true, instance })
    return this
  }

  /**
   * 快捷方式：register() 默认为单例
   */
  register<T>(token: Token, factory: Factory<T>): this {
    return this.registerSingleton(token, factory)
  }

  /**
   * 解析依赖
   */
  resolve<T>(token: Token): T {
    const reg = this.registrations.get(token)
    if (!reg) {
      throw new Error(`[Container] 未注册的依赖: ${String(token)}`)
    }

    // 单例已有实例，直接返回
    if (reg.singleton && reg.instance !== undefined) {
      return reg.instance as T
    }

    // 循环依赖检测
    if (this.resolving.has(token)) {
      throw new Error(`[Container] 循环依赖: ${String(token)}`)
    }

    this.resolving.add(token)
    try {
      const instance = reg.factory(this) as T
      if (reg.singleton) {
        reg.instance = instance
      }
      return instance
    } finally {
      this.resolving.delete(token)
    }
  }

  /**
   * 检查是否已注册
   */
  has(token: Token): boolean {
    return this.registrations.has(token)
  }

  /**
   * 清除所有注册（主要用于测试）
   */
  reset(): void {
    this.registrations.clear()
    this.resolving.clear()
  }
}

// 全局容器实例
export const container = new Container()
export { Container }
