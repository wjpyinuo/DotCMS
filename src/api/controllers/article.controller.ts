/**
 * 文章控制器
 *
 * 职责：文章 CRUD、批量操作、浏览量防刷
 * 优化：
 * - 浏览量防刷支持 Redis（多实例部署）+ 内存降级
 * - 列表支持游标分页（大数据集性能更优）
 * - 删除使用事务保护
 */
import prisma from '../../database/prisma/client.js';
import { success, paginate } from '../../utils/response.js';
import { AppError } from '../../core/app-error.js';
import { logger } from '../../utils/logger.js';

// ================================================================
// 浏览量防刷 — 优先 Redis，降级内存 Map
// ================================================================
const VIEW_COOLDOWN = 5 * 60_000; // 5 分钟

// 内存降级方案
const memoryViewTracker = new Map();
const VIEW_TRACKER_MAX = 100_000;

/**
 * 判断是否应计浏览量
 * 优先使用 Redis（支持多实例），失败时降级到内存
 */
async function shouldCountView(ip, articleId) {
  const key = `view:${ip}:${articleId}`;

  // 尝试 Redis
  try {
    const { getCache } = await import('../../core/cache/index.js');
    const cache = getCache();
    if (cache.driverType === 'redis') {
      const exists = await cache.get(key);
      if (exists) return false;
      await cache.set(key, '1', Math.ceil(VIEW_COOLDOWN / 1000));
      return true;
    }
  } catch { /* 降级到内存 */ }

  // 内存降级
  const lastView = memoryViewTracker.get(key);
  if (lastView && Date.now() - lastView < VIEW_COOLDOWN) return false;
  memoryViewTracker.set(key, Date.now());

  // 定期清理（避免内存泄漏）
  if (memoryViewTracker.size > VIEW_TRACKER_MAX) {
    const now = Date.now();
    for (const [k, v] of memoryViewTracker) {
      if (now - v > VIEW_COOLDOWN) memoryViewTracker.delete(k);
    }
  }
  return true;
}

// ================================================================
// 允许的排序字段（白名单，防止注入）
// ================================================================
const ALLOWED_SORTS = new Set([
  'createdAt', 'updatedAt', 'viewCount', 'title',
  'isTop', 'isRecommend', 'publishAt', 'sortOrder',
]);

// ================================================================
// 文章列表（支持 offset 分页 + 游标分页）
// ================================================================
export async function list(req, res, next) {
  try {
    const {
      page = 1, pageSize = 20,
      cursor,           // 游标分页：传入上一页最后一条的 ID
      keyword, categoryId, tagId, status,
      isTop, isRecommend,
      sort = 'createdAt', order = 'desc',
    } = req.query;

    const finalSort = ALLOWED_SORTS.has(sort) ? sort : 'createdAt';
    const finalOrder = order === 'asc' ? 'asc' : 'desc';
    const take = Math.min(Number(pageSize) || 20, 100); // 最大 100 条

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

    // 游标分页（大数据集性能更优）
    if (cursor) {
      const items = await prisma.article.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          author: { select: { id: true, nickname: true } },
          tags: { select: { id: true, name: true } },
          _count: { select: { comments: true } },
        },
        orderBy: { [finalSort]: finalOrder },
        cursor: { id: cursor },
        skip: 1, // 跳过游标自身
        take,
      });

      return res.json(success({
        items,
        nextCursor: items.length === take ? items[items.length - 1].id : null,
        hasMore: items.length === take,
      }));
    }

    // Offset 分页（兼容现有前端）
    const skip = (Number(page) - 1) * take;

    // 使用 $transaction 保证 count 和 findMany 一致性
    const [items, total] = await prisma.$transaction([
      prisma.article.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          author: { select: { id: true, nickname: true } },
          tags: { select: { id: true, name: true } },
          _count: { select: { comments: true } },
        },
        orderBy: { [finalSort]: finalOrder },
        skip,
        take,
      }),
      prisma.article.count({ where }),
    ]);

    res.json(paginate(items, total, page, take));
  } catch (err) { next(err); }
}

// ================================================================
// 文章详情
// ================================================================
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

    // 浏览量防刷（Redis 优先，内存降级）
    if (await shouldCountView(req.ip, article.id)) {
      // 异步更新，不阻塞响应
      prisma.article.update({
        where: { id: article.id },
        data: { viewCount: { increment: 1 } },
      }).catch(err => logger.warn(`浏览量更新失败: ${article.id}`, err));
    }

    res.json(success(article));
  } catch (err) { next(err); }
}

// ================================================================
// 创建文章
// ================================================================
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

    // 标签处理 — 批量 upsert 减少数据库往返
    const tagConnect = [];
    if (tags.length > 0) {
      for (const tagName of tags) {
        const tagSlug = tagName.toLowerCase().replace(/\s+/g, '-');
        const tag = await prisma.tag.upsert({
          where: { name: tagName },
          update: {},
          create: { name: tagName, slug: tagSlug },
        });
        tagConnect.push({ id: tag.id });
      }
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
        ...(tagConnect.length > 0 && { tags: { connect: tagConnect } }),
      },
      include: {
        category: true,
        tags: true,
        author: { select: { id: true, nickname: true } },
      },
    });

    res.status(201).json(success(article, '创建成功'));
  } catch (err) { next(err); }
}

// ================================================================
// 更新文章
// ================================================================
export async function update(req, res, next) {
  try {
    const { id } = req.params;
    const body = req.body;

    // 检查文章是否存在
    const existing = await prisma.article.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw AppError.notFound('文章');

    const data = {};
    const fields = [
      'title', 'slug', 'excerpt', 'content', 'cover', 'categoryId',
      'isTop', 'isRecommend', 'seoTitle', 'seoKeywords', 'seoDesc',
    ];
    for (const f of fields) {
      if (body[f] !== undefined) data[f] = body[f];
    }
    if (body.status !== undefined) data.status = Number(body.status);
    if (body.publishAt !== undefined) {
      data.publishAt = body.publishAt ? new Date(body.publishAt) : null;
    }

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

// ================================================================
// 删除文章（事务保护）
// ================================================================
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

// ================================================================
// 批量操作（事务保护）
// ================================================================
export async function batch(req, res, next) {
  try {
    const { action, ids } = req.body;
    if (!ids?.length) throw AppError.badRequest('请选择文章');

    const operations = {
      publish: () => prisma.article.updateMany({
        where: { id: { in: ids } },
        data: { status: 1 },
      }),
      draft: () => prisma.article.updateMany({
        where: { id: { in: ids } },
        data: { status: 0 },
      }),
      top: () => prisma.article.updateMany({
        where: { id: { in: ids } },
        data: { isTop: true },
      }),
      untop: () => prisma.article.updateMany({
        where: { id: { in: ids } },
        data: { isTop: false },
      }),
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
