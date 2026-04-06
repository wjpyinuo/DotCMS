// 文章控制器
import prisma from '../../database/prisma/client.js';
import { success, paginate } from '../../utils/response.js';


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

    // 白名单校验 sort 和 order，防止注入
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
    const article = await prisma.article.findFirst({
      where: { OR: [{ id }, { slug: id }] },
      include: {
        category: true,
        author: { select: { id: true, nickname: true, avatar: true } },
        tags: true,
      },
    });

    if (!article) {
      return res.status(404).json({ code: 404, message: '文章不存在' });
    }

    // 增加浏览量
    await prisma.article.update({
      where: { id: article.id },
      data: { viewCount: { increment: 1 } },
    });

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

    // 自动生成 slug
    const finalSlug = slug || title.toLowerCase()
      .replace(/[^\w\u4e00-\u9fa5]+/g, '-')
      .replace(/^-|-$/g, '')
      .substring(0, 100) || `article-${Date.now()}`;

    // 标签处理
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
        title,
        slug: finalSlug,
        excerpt,
        content,
        cover,
        status: Number(status),
        publishAt: publishAt ? new Date(publishAt) : null,
        categoryId,
        isTop: Boolean(isTop),
        isRecommend: Boolean(isRecommend),
        seoTitle,
        seoKeywords,
        seoDesc,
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
    const {
      title, slug, excerpt, content, cover,
      status, publishAt, categoryId,
      tags, isTop, isRecommend,
      seoTitle, seoKeywords, seoDesc,
    } = req.body;

    const data = {};
    if (title !== undefined) data.title = title;
    if (slug !== undefined) data.slug = slug;
    if (excerpt !== undefined) data.excerpt = excerpt;
    if (content !== undefined) data.content = content;
    if (cover !== undefined) data.cover = cover;
    if (status !== undefined) data.status = Number(status);
    if (publishAt !== undefined) data.publishAt = publishAt ? new Date(publishAt) : null;
    if (categoryId !== undefined) data.categoryId = categoryId;
    if (isTop !== undefined) data.isTop = Boolean(isTop);
    if (isRecommend !== undefined) data.isRecommend = Boolean(isRecommend);
    if (seoTitle !== undefined) data.seoTitle = seoTitle;
    if (seoKeywords !== undefined) data.seoKeywords = seoKeywords;
    if (seoDesc !== undefined) data.seoDesc = seoDesc;

    // 标签更新
    if (tags !== undefined) {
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
    await prisma.article.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}

/**
 * 批量操作
 */
export async function batch(req, res, next) {
  try {
    const { action, ids } = req.body;
    if (!ids || !ids.length) {
      return res.status(400).json({ code: 400, message: '请选择文章' });
    }

    switch (action) {
      case 'publish':
        await prisma.article.updateMany({ where: { id: { in: ids } }, data: { status: 1 } });
        break;
      case 'draft':
        await prisma.article.updateMany({ where: { id: { in: ids } }, data: { status: 0 } });
        break;
      case 'delete':
        await prisma.article.deleteMany({ where: { id: { in: ids } } });
        break;
      case 'top':
        await prisma.article.updateMany({ where: { id: { in: ids } }, data: { isTop: true } });
        break;
      default:
        return res.status(400).json({ code: 400, message: '不支持的操作' });
    }

    res.json(success(null, '批量操作成功'));
  } catch (err) { next(err); }
}
