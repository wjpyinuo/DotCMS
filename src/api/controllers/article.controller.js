/**
 * 文章控制器
 *
 * 职责：文章 CRUD、批量操作、浏览量防刷
 */
import prisma from '../../database/prisma/client.js';
import { success, paginate } from '../../utils/response.js';
import { AppError } from '../../core/app-error.js';

// 浏览量防刷：IP+文章ID 去重，5分钟内不重复计数
const viewTracker = new Map();
const VIEW_COOLDOWN = 5 * 60 * 1000; // 5 分钟

function shouldCountView(ip, articleId) {
  const key = `${ip}:${articleId}`;
  const lastView = viewTracker.get(key);
  if (lastView && Date.now() - lastView < VIEW_COOLDOWN) return false;
  viewTracker.set(key, Date.now());
  // 定期清理（避免内存泄漏）
  if (viewTracker.size > 100_000) {
    const now = Date.now();
    for (const [k, v] of viewTracker) {
      if (now - v > VIEW_COOLDOWN) viewTracker.delete(k);
    }
  }
  return true;
}

/**
 * 文章列表
 */
export async function list(req, res, next) {
  try {
    const {
      page = 1, pageSize = 20,
      keyword, categoryId, tagId, status,
      isTop, isRecommend, sort = 'createdAt', order = 'desc',
    } = req.query;

    const allowedSorts = ['createdAt', 'updatedAt', 'viewCount', 'title', 'isTop', 'isRecommend', 'publishAt', 'sortOrder'];
    const finalSort = allowedSorts.includes(sort) ? sort : 'createdAt';
    const finalOrder = order === 'asc' ? 'asc' : 'desc';

    const where = {};
    if (keyword) {
      where.OR = [
        { title: { contains: keyword } },
        { excerpt: { contains: keyword } },
      ];
    }
    if (categoryId) where.categoryId = categoryId;
    if (status !== undefined) where.status = Number(status);
    if (isTop !== undefined) where.isTop = isTop === 'true';
    if (isRecommend !== undefined) where.isRecommend = isRecommend === 'true';
    if (tagId) where.tags = { some: { id: tagId } };

    const [list, total] = await Promise.all([
      prisma.article.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          author: { select: { id: true, nickname: true } },
          tags: { select: { id: true, name: true } },
          _count: { select: { comments: true } },
        },
        orderBy: { [finalSort]: finalOrder },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.article.count({ where }),
    ]);

    res.json(paginate(list, total, page, pageSize));
  } catch (err) { next(err); }
}

/**
 * 文章详情
 */
export async function detail(req, res, next) {
  try {
    const { id } = req.params;
    // UUID 格式按 ID 查，否则按 slug 查，避免 slug 传 UUID 泄露数据
    const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    const article = await prisma.article.findUnique({
      where: isUUID ? { id } : { slug: id },
      include: {
        category: true,
        author: { select: { id: true, nickname: true, avatar: true } },
        tags: true,
      },
    });
    if (!article) throw AppError.notFound('文章');

    // 浏览量防刷
    if (shouldCountView(req.ip, article.id)) {
      await prisma.article.update({
        where: { id: article.id },
        data: { viewCount: { increment: 1 } },
      });
    }

    res.json(success(article));
  } catch (err) { next(err); }
}

/**
 * 创建文章
 */
export async function create(req, res, next) {
  try {
    const {
      title, slug, excerpt = '', content = '',
      cover = '', status = 0, publishAt,
      categoryId, tags = [],
      isTop = false, isRecommend = false,
      seoTitle = '', seoKeywords = '', seoDesc = '',
    } = req.body;

    if (!title?.trim()) throw AppError.badRequest('标题不能为空');

    const finalSlug = slug || title.toLowerCase()
      .replace(/[^\w\u4e00-\u9fa5]+/g, '-')
      .replace(/^-|-$/g, '')
      .substring(0, 100) || `article-${Date.now()}`;

    // 标签处理
    const tagConnect = [];
    for (const tagName of tags) {
      const tagSlug = tagName.toLowerCase().replace(/\s+/g, '-');
      const tag = await prisma.tag.upsert({
        where: { name: tagName },
        update: {},
        create: { name: tagName, slug: tagSlug },
      });
      tagConnect.push({ id: tag.id });
    }

    const article = await prisma.article.create({
      data: {
        title: title.trim(),
        slug: finalSlug,
        excerpt, content, cover,
        status: Number(status),
        publishAt: publishAt ? new Date(publishAt) : null,
        categoryId,
        isTop: Boolean(isTop),
        isRecommend: Boolean(isRecommend),
        seoTitle, seoKeywords, seoDesc,
        authorId: req.user.id,
        tags: { connect: tagConnect },
      },
      include: { category: true, tags: true, author: { select: { id: true, nickname: true } } },
    });

    res.status(201).json(success(article, '创建成功'));
  } catch (err) { next(err); }
}

/**
 * 更新文章
 */
export async function update(req, res, next) {
  try {
    const { id } = req.params;
    const body = req.body;

    const data = {};
    const fields = ['title', 'slug', 'excerpt', 'content', 'cover', 'categoryId',
      'isTop', 'isRecommend', 'seoTitle', 'seoKeywords', 'seoDesc'];
    for (const f of fields) {
      if (body[f] !== undefined) data[f] = body[f];
    }
    if (body.status !== undefined) data.status = Number(body.status);
    if (body.publishAt !== undefined) data.publishAt = body.publishAt ? new Date(body.publishAt) : null;

    // 标签更新
    if (body.tags !== undefined) {
      const tagConnect = [];
      for (const tagName of body.tags) {
        const tagSlug = tagName.toLowerCase().replace(/\s+/g, '-');
        const tag = await prisma.tag.upsert({
          where: { name: tagName },
          update: {},
          create: { name: tagName, slug: tagSlug },
        });
        tagConnect.push({ id: tag.id });
      }
      data.tags = { set: tagConnect };
    }

    const article = await prisma.article.update({
      where: { id },
      data,
      include: { category: true, tags: true },
    });

    res.json(success(article, '更新成功'));
  } catch (err) { next(err); }
}

/**
 * 删除文章
 */
export async function remove(req, res, next) {
  try {
    const { id } = req.params;

    // 事务：删除文章及其关联数据
    await prisma.$transaction([
      prisma.favorite.deleteMany({ where: { articleId: id } }),
      prisma.comment.deleteMany({ where: { articleId: id } }),
      prisma.productSku.deleteMany({ where: { articleId: id } }),
      prisma.article.delete({ where: { id } }),
    ]);

    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}

/**
 * 批量操作（事务保护）
 */
export async function batch(req, res, next) {
  try {
    const { action, ids } = req.body;
    if (!ids?.length) throw AppError.badRequest('请选择文章');

    const operations = {
      publish: () => prisma.article.updateMany({ where: { id: { in: ids } }, data: { status: 1 } }),
      draft: () => prisma.article.updateMany({ where: { id: { in: ids } }, data: { status: 0 } }),
      top: () => prisma.article.updateMany({ where: { id: { in: ids } }, data: { isTop: true } }),
      untop: () => prisma.article.updateMany({ where: { id: { in: ids } }, data: { isTop: false } }),
      delete: () => prisma.$transaction([
        prisma.favorite.deleteMany({ where: { articleId: { in: ids } } }),
        prisma.comment.deleteMany({ where: { articleId: { in: ids } } }),
        prisma.productSku.deleteMany({ where: { articleId: { in: ids } } }),
        prisma.article.deleteMany({ where: { id: { in: ids } } }),
      ]),
    };

    const op = operations[action];
    if (!op) throw AppError.badRequest('不支持的操作');

    await op();
    res.json(success(null, '批量操作成功'));
  } catch (err) { next(err); }
}
