/**
 * Qidot CMS — 依赖注入容器
 * 
 * 轻量级 IoC 容器，支持：
 * - 单例注册（instance）
 * - 工厂注册（factory）— 每次获取创建新实例
 * - 延迟加载（singleton lazy）
 * - 服务解析（resolve）
 */

type Factory<T> = () => T;

interface ServiceEntry {
  type: 'instance' | 'factory' | 'singleton';
  value: unknown;
  factory?: Factory<unknown>;
}

class ContainerImpl {
  private services = new Map<string, ServiceEntry>();

  /** 注册单例实例 */
  instance<T>(name: string, value: T): this {
    this.services.set(name, { type: 'instance', value });
    return this;
  }

  /** 注册工厂函数（每次 resolve 创建新实例） */
  factory<T>(name: string, factory: Factory<T>): this {
    this.services.set(name, { type: 'factory', value: null, factory });
    return this;
  }

  /** 注册惰性单例（首次 resolve 时创建，之后复用） */
  singleton<T>(name: string, factory: Factory<T>): this {
    this.services.set(name, { type: 'singleton', value: null, factory });
    return this;
  }

  /** 解析服务 */
  resolve<T>(name: string): T {
    const entry = this.services.get(name);
    if (!entry) {
      throw new Error(`服务未注册: ${name}`);
    }

    switch (entry.type) {
      case 'instance':
        return entry.value as T;
      case 'factory':
        return entry.factory!() as T;
      case 'singleton':
        if (entry.value === null) {
          entry.value = entry.factory!();
        }
        return entry.value as T;
    }
  }

  /** 安全获取（不存在返回 undefined） */
  tryResolve<T>(name: string): T | undefined {
    try {
      return this.resolve<T>(name);
    } catch {
      return undefined;
    }
  }

  /** 检查服务是否已注册 */
  has(name: string): boolean {
    return this.services.has(name);
  }

  /** 移除服务 */
  remove(name: string): boolean {
    return this.services.delete(name);
  }

  /** 获取所有已注册服务名 */
  list(): string[] {
    return Array.from(this.services.keys());
  }

  /** 清空容器 */
  clear(): void {
    this.services.clear();
  }
}

export const container = new ContainerImpl();
export type { ContainerImpl as Container };
