/**
 * Article Model
 */
import { BaseModel } from './BaseModel.js';

export class ArticleModel extends BaseModel {
  constructor() {
    super('article', '文章');
  }

  /**
   * 发布文章列表（公开查询）
   */
  async publishedList(options = {}) {
    const { page, pageSize, categoryId, tagId, keyword, sort, order } = options;

    const where = { status: 1 };
    if (categoryId) where.categoryId = categoryId;
    if (tagId) where.tags = { some: { id: tagId } };
    if (keyword) {
      where.OR = [
        { title: { contains: keyword } },
        { excerpt: { contains: keyword } },
      ];
    }

    const allowedSorts = ['createdAt', 'updatedAt', 'viewCount', 'publishAt', 'sortOrder'];
    const orderBy = {};
    const finalSort = allowedSorts.includes(sort) ? sort : 'createdAt';
    orderBy[finalSort] = order === 'asc' ? 'asc' : 'desc';

    // 置顶优先
    const finalOrderBy = [{ isTop: 'desc' }, orderBy];

    return this.paginate(where, {
      page: page || 1,
      pageSize: pageSize || 20,
      orderBy: finalOrderBy,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        author: { select: { id: true, nickname: true } },
        tags: { select: { id: true, name: true } },
        _count: { select: { comments: true } },
      },
    });
  }

  /**
   * 文章详情（含浏览量递增）
   */
  async getDetail(identifier) {
    const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identifier);
    const where = isUUID ? { id: identifier } : { slug: identifier };

    const article = await this.findFirst(where, {
      category: true,
      author: { select: { id: true, nickname: true, avatar: true } },
      tags: true,
    });

    if (!article) throw new (await import('../core/app-error.js')).AppError.notFound('文章');
    return article;
  }

  /**
   * 增加浏览量
   */
  async incrementView(id) {
    return this.model.update({
      where: { id },
      data: { viewCount: { increment: 1 } },
    });
  }

  /**
   * 获取推荐文章
   */
  async getRecommended(limit = 6) {
    return this.findAll(
      { status: 1, isRecommend: true },
      {
        orderBy: { createdAt: 'desc' },
        take: limit,
        include: {
          category: { select: { name: true, slug: true } },
        },
      }
    );
  }

  /**
   * 获取热门文章
   */
  async getHot(limit = 10) {
    return this.findAll(
      { status: 1 },
      {
        orderBy: { viewCount: 'desc' },
        take: limit,
        include: {
          category: { select: { name: true, slug: true } },
        },
      }
    );
  }

  /**
   * 带事务的删除（级联清理关联数据）
   */
  async deleteWithRelations(id) {
    return this.transaction([
      this.model.deleteMany ? undefined : null, // noop
      prisma.favorite.deleteMany({ where: { articleId: id } }),
      prisma.comment.deleteMany({ where: { articleId: id } }),
      prisma.productSku.deleteMany({ where: { articleId: id } }),
      this.model.delete({ where: { id } }),
    ].filter(Boolean));
  }
}

import prisma from '../database/prisma/client.js';
export const articleModel = new ArticleModel();
