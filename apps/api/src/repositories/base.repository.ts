/**
 * Base Repository — 数据访问层基类
 *
 * 封装通用 CRUD 操作，Service 层通过 Repository 接口访问数据库。
 * 好处：
 *   - Service 不直接依赖 Prisma（可替换 ORM）
 *   - 统一缓存策略注入点
 *   - 查询逻辑集中管理，避免重复
 */
import { prisma } from '@dotcms/db'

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
 * 创建 Repository 基类工厂
 * 每个实体 Repository 继承此类，获得基础 CRUD 能力
 */
export abstract class BaseRepository<
  TModel,
  TCreateInput,
  TUpdateInput,
  TWhereInput = Record<string, unknown>,
> {
  protected abstract readonly modelName: keyof typeof prisma

  protected get model() {
    return prisma[this.modelName] as any
  }

  async findById(id: string, include?: any): Promise<TModel | null> {
    return this.model.findUnique({ where: { id }, include })
  }

  async findMany(options: FindManyOptions<TWhereInput, any, any>): Promise<TModel[]> {
    return this.model.findMany(options)
  }

  async count(where?: TWhereInput): Promise<number> {
    return this.model.count({ where })
  }

  async create(data: TCreateInput, include?: any): Promise<TModel> {
    return this.model.create({ data, include })
  }

  async update(id: string, data: TUpdateInput, include?: any): Promise<TModel> {
    return this.model.update({ where: { id }, data, include })
  }

  async delete(id: string): Promise<TModel> {
    return this.model.delete({ where: { id } })
  }

  async updateMany(where: TWhereInput, data: Partial<TUpdateInput>): Promise<{ count: number }> {
    return this.model.updateMany({ where, data })
  }

  /**
   * 分页查询
   */
  async findPaginated(
    params: PaginationParams,
    options: Omit<FindManyOptions<TWhereInput, any, any>, 'skip' | 'take'>,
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
