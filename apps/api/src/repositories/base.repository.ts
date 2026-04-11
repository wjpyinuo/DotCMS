/**
 * Base Repository — 数据访问层基类 v2
 *
 * 变更：PrismaClient 通过构造函数注入，而非模块级 import。
 * 这使得测试时可以传入 mock prisma，生产环境通过 DI 容器注入真实 prisma。
 */
import type { PrismaClient } from '@prisma/client'

export interface PaginationParams {
  page: number
  pageSize: number
}

export interface PaginatedResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface FindManyOptions<TWhere, TOrderBy, TInclude> {
  where?: TWhere
  orderBy?: TOrderBy
  include?: TInclude
  skip?: number
  take?: number
}

/**
 * Repository 基类 — 通过构造函数注入 PrismaClient
 *
 * 子类示例：
 *   class ArticleRepository extends BaseRepository<...> {
 *     protected modelName = 'article' as const
 *     // 直接使用 this.prisma.article 访问模型
 *   }
 *
 * 使用：
 *   const repo = new ArticleRepository(prisma)
 *   // 或通过工厂：
 *   const repo = createArticleRepository(prisma)
 */
export abstract class BaseRepository<TModel, TCreateInput, TUpdateInput, TWhereInput = Record<string, unknown>> {
  protected abstract readonly modelName: string

  constructor(protected readonly prisma: PrismaClient) {}

  /**
   * 租户感知查询 — 显式传入 tenantId，绕过 middleware 依赖
   * 用于需要确定性租户隔离的场景（如跨租户管理操作）
   */
  protected async tenantFindById(
    id: string,
    tenantId: string,
    include?: Record<string, unknown>,
  ): Promise<TModel | null> {
    return this.model.findFirst({ where: { id, tenantId }, include }) as Promise<TModel | null>
  }

  /** Prisma 动态模型代理 */
  protected get model(): Record<string, (...args: unknown[]) => Promise<unknown>> {
    return (this.prisma as unknown as Record<string, unknown>)[this.modelName] as Record<
      string,
      (...args: unknown[]) => Promise<unknown>
    >
  }

  async findById(id: string, include?: Record<string, unknown>): Promise<TModel | null> {
    // 使用 findFirst 而非 findUnique，确保 Prisma middleware 能正确注入 tenantId
    // findUnique 的 where 约束（仅 @unique/@id 字段）会阻止 tenantId 注入，导致跨租户泄露
    return this.model.findFirst({ where: { id }, include }) as Promise<TModel | null>
  }

  async findMany(
    options: FindManyOptions<TWhereInput, Record<string, unknown>, Record<string, unknown>>,
  ): Promise<TModel[]> {
    return this.model.findMany(options) as Promise<TModel[]>
  }

  async count(where?: TWhereInput): Promise<number> {
    return this.model.count({ where }) as Promise<number>
  }

  async create(data: TCreateInput, include?: Record<string, unknown>): Promise<TModel> {
    return this.model.create({ data, include }) as Promise<TModel>
  }

  async update(id: string, data: TUpdateInput, include?: Record<string, unknown>): Promise<TModel> {
    return this.model.update({ where: { id }, data, include }) as Promise<TModel>
  }

  async delete(id: string): Promise<TModel> {
    return this.model.delete({ where: { id } }) as Promise<TModel>
  }

  async updateMany(where: TWhereInput, data: Partial<TUpdateInput>): Promise<{ count: number }> {
    return this.model.updateMany({ where, data }) as Promise<{ count: number }>
  }

  async findPaginated(
    params: PaginationParams,
    options: Omit<FindManyOptions<TWhereInput, Record<string, unknown>, Record<string, unknown>>, 'skip' | 'take'>,
  ): Promise<PaginatedResult<TModel>> {
    const { page, pageSize } = params
    const skip = (page - 1) * pageSize

    const [items, total] = await Promise.all([
      this.model.findMany({ ...options, skip, take: pageSize }),
      this.model.count({ where: options.where }),
    ])

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    }
  }
}
