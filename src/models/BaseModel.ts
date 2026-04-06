/**
 * 基础 Model 类
 *
 * 所有业务 Model 继承此类，提供：
 * - CRUD 封装
 * - 查询范围 (scope)
 * - 分页
 * - 事务
 * - 缓存集成
 * - 事件触发
 */
import prisma from '../database/prisma/client.js';
import { cache } from '../core/cache/index.js';
import { eventBus } from '../core/events.js';
import { AppError } from '../core/app-error.js';

export class BaseModel {
  /**
   * @param {string} modelName - Prisma model 名称 (如 'article')
   * @param {string} entityName - 实体中文名 (如 '文章')
   */
  constructor(modelName, entityName = '') {
    this.model = prisma[modelName];
    this.modelName = modelName;
    this.entityName = entityName || modelName;
    this.cachePrefix = `${modelName}:`;
    this.cacheTTL = 3600;

    if (!this.model) {
      throw new Error(`Prisma model "${modelName}" 不存在`);
    }
  }

  // ---- 查询方法 ----

  /**
   * 根据 ID 查找
   */
  async findById(id, include = null) {
    const cacheKey = `${this.cachePrefix}${id}`;

    return cache.remember(cacheKey, this.cacheTTL, async () => {
      return this.model.findUnique({
        where: { id },
        ...(include && { include }),
      });
    });
  }

  /**
   * 查找单条（条件匹配）
   */
  async findFirst(where, include = null) {
    return this.model.findFirst({
      where,
      ...(include && { include }),
    });
  }

  /**
   * 查找或报错
   */
  async findOrFail(id, include = null) {
    const record = await this.findById(id, include);
    if (!record) throw AppError.notFound(this.entityName);
    return record;
  }

  /**
   * 分页查询
   */
  async paginate(where = {}, options = {}) {
    const {
      page = 1,
      pageSize = 20,
      orderBy = { createdAt: 'desc' },
      include = null,
    } = options;

    const skip = (Number(page) - 1) * Number(pageSize);

    const [list, total] = await Promise.all([
      this.model.findMany({
        where,
        orderBy,
        skip,
        take: Number(pageSize),
        ...(include && { include }),
      }),
      this.model.count({ where }),
    ]);

    return {
      list,
      pagination: {
        total,
        page: Number(page),
        pageSize: Number(pageSize),
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  /**
   * 查找全部
   */
  async findAll(where = {}, options = {}) {
    const { orderBy, include, take } = options;
    return this.model.findMany({
      where,
      ...(orderBy && { orderBy }),
      ...(include && { include }),
      ...(take && { take }),
    });
  }

  // ---- 写入方法 ----

  /**
   * 创建
   */
  async create(data, include = null) {
    const record = await this.model.create({
      data,
      ...(include && { include }),
    });

    // 触发创建事件
    await eventBus.emitAsync(`${this.modelName}.created`, { record });

    return record;
  }

  /**
   * 更新
   */
  async update(id, data, include = null) {
    const record = await this.model.update({
      where: { id },
      data,
      ...(include && { include }),
    });

    // 清除缓存
    await this.clearCache(id);

    // 触发更新事件
    await eventBus.emitAsync(`${this.modelName}.updated`, { record });

    return record;
  }

  /**
   * 删除
   */
  async delete(id) {
    const record = await this.model.delete({ where: { id } });

    // 清除缓存
    await this.clearCache(id);

    // 触发删除事件
    await eventBus.emitAsync(`${this.modelName}.deleted`, { record });

    return record;
  }

  /**
   * 批量删除
   */
  async deleteMany(where) {
    const result = await this.model.deleteMany({ where });
    return result;
  }

  /**
   * 批量更新
   */
  async updateMany(where, data) {
    return this.model.updateMany({ where, data });
  }

  /**
   * upsert（存在则更新，不存在则创建）
   */
  async upsert(where, create, update, include = null) {
    return this.model.upsert({
      where,
      create,
      update,
      ...(include && { include }),
    });
  }

  /**
   * 计数
   */
  async count(where = {}) {
    return this.model.count({ where });
  }

  /**
   * 是否存在
   */
  async exists(where) {
    const count = await this.model.count({ where });
    return count > 0;
  }

  // ---- 事务 ----

  /**
   * 执行事务
   */
  async transaction(operations) {
    return prisma.$transaction(operations);
  }

  // ---- 缓存 ----

  async clearCache(id) {
    await cache.delete(`${this.cachePrefix}${id}`);
  }

  async clearCacheAll() {
    const keys = await cache.keys(`${this.cachePrefix}*`);
    for (const key of keys) {
      await cache.delete(key);
    }
  }
}
