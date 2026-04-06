/**
 * 服务容器（轻量级 IoC）
 *
 * 提供依赖注册、解析、单例管理
 *
 * 用法：
 *   import { container } from '../core/container/index.js';
 *
 *   // 注册
 *   container.singleton('cache', () => new CacheManager());
 *   container.bind('mailer', () => new MailService());
 *
 *   // 解析
 *   const cache = container.get('cache');
 */
import { logger } from '../../utils/logger.js';

class ServiceContainer {
  constructor() {
    this._bindings = new Map();   // 工厂函数
    this._instances = new Map();  // 单例缓存
    this._aliases = new Map();    // 别名
  }

  /**
   * 注册单例（全局唯一实例）
   */
  singleton(name, factory) {
    this._bindings.set(name, { factory, shared: true });
    return this;
  }

  /**
   * 注册瞬态（每次 get 创建新实例）
   */
  bind(name, factory) {
    this._bindings.set(name, { factory, shared: false });
    return this;
  }

  /**
   * 直接注册已有实例
   */
  instance(name, instance) {
    this._instances.set(name, instance);
    return this;
  }

  /**
   * 注册别名
   */
  alias(name, target) {
    this._aliases.set(name, target);
    return this;
  }

  /**
   * 解析服务
   */
  get(name) {
    // 解析别名
    const realName = this._aliases.get(name) || name;

    // 已有实例直接返回
    if (this._instances.has(realName)) {
      return this._instances.get(realName);
    }

    // 查找绑定
    const binding = this._bindings.get(realName);
    if (!binding) {
      throw new Error(`服务未注册: ${realName}`);
    }

    // 创建实例
    const instance = binding.factory(this);

    // 单例缓存
    if (binding.shared) {
      this._instances.set(realName, instance);
    }

    return instance;
  }

  /**
   * 检查服务是否已注册
   */
  has(name) {
    return this._instances.has(name) || this._bindings.has(name) || this._aliases.has(name);
  }

  /**
   * 移除服务
   */
  remove(name) {
    this._instances.delete(name);
    this._bindings.delete(name);
    this._aliases.delete(name);
  }

  /**
   * 获取所有已注册服务名
   */
  list() {
    return [
      ...new Set([
        ...this._bindings.keys(),
        ...this._instances.keys(),
      ]),
    ];
  }
}

// ---- 单例容器 ----
export const container = new ServiceContainer();

// ---- 内置服务注册 ----
// 在 app.js 启动时调用，避免循环依赖
export function registerBuiltinServices() {
  // 服务在 app.js 中通过 container.instance() 注册
  // 这里只做别名映射
  logger.debug('服务容器就绪');
}
