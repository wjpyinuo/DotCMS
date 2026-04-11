/**
 * DI 装饰器 — 为自研容器提供 @Injectable / @Inject 语法糖
 *
 * 使用方式：
 *   @Injectable(Tokens.articleService)
 *   class ArticleService {
 *     constructor(@Inject(Tokens.articleRepository) private repo: ArticleRepository) {}
 *   }
 *
 * 等价于：
 *   container.registerSingleton(Tokens.articleService, (c) =>
 *     new ArticleService(c.resolve(Tokens.articleRepository))
 *   )
 *
 * 注意：需要 tsconfig.json 中 experimentalDecorators: true
 */
import { container, type Container } from './container'

type Token = string | symbol

/**
 * @Injectable(token) — 标记类为可注入服务
 * 自动注册为 Singleton
 */
export function Injectable(token: Token): ClassDecorator {
  return function (target: any) {
    // 从构造函数参数的 @Inject 元数据推断依赖
    const params: Token[] = Reflect.getMetadata('design:paramtypes', target) || []
    const injectTokens: (Token | undefined)[] = Reflect.getOwnMetadata('inject:tokens', target) || []

    container.registerSingleton(token, (c: Container) => {
      const args: unknown[] = []
      for (let i = 0; i < params.length; i++) {
        const injectToken = injectTokens[i]
        if (injectToken) {
          args.push(c.resolve(injectToken))
        }
        // 如果没有 @Inject，跳过（可能是非 DI 参数）
      }
      return new target(...args)
    })

    // 存储类引用，方便测试时替换
    Reflect.defineMetadata('injectable:token', token, target)
  }
}

/**
 * @Inject(token) — 标记构造函数参数的注入 token
 */
export function Inject(token: Token): ParameterDecorator {
  return function (target: any, _propertyKey: string | symbol | undefined, parameterIndex: number) {
    const existing: (Token | undefined)[] = Reflect.getOwnMetadata('inject:tokens', target) || []
    existing[parameterIndex] = token
    Reflect.defineMetadata('inject:tokens', existing, target)
  }
}

/**
 * @Singleton(token) — @Injectable 的别名，语义更明确
 */
export function Singleton(token: Token): ClassDecorator {
  return Injectable(token)
}

/**
 * @Scoped(token) — 注册为作用域级（per-request 复用）
 */
export function Scoped(token: Token): ClassDecorator {
  return function (target: any) {
    const injectTokens: (Token | undefined)[] = Reflect.getOwnMetadata('inject:tokens', target) || []

    container.registerScoped(token, (c: Container) => {
      const params: Token[] = Reflect.getMetadata('design:paramtypes', target) || []
      const args: unknown[] = []
      for (let i = 0; i < params.length; i++) {
        const injectToken = injectTokens[i]
        if (injectToken) args.push(c.resolve(injectToken))
      }
      return new target(...args)
    })

    Reflect.defineMetadata('injectable:token', token, target)
  }
}

/**
 * @Transient(token) — 注册为瞬态（每次 resolve 新建）
 */
export function Transient(token: Token): ClassDecorator {
  return function (target: any) {
    const injectTokens: (Token | undefined)[] = Reflect.getOwnMetadata('inject:tokens', target) || []

    container.registerTransient(token, (c: Container) => {
      const params: Token[] = Reflect.getMetadata('design:paramtypes', target) || []
      const args: unknown[] = []
      for (let i = 0; i < params.length; i++) {
        const injectToken = injectTokens[i]
        if (injectToken) args.push(c.resolve(injectToken))
      }
      return new target(...args)
    })

    Reflect.defineMetadata('injectable:token', token, target)
  }
}
