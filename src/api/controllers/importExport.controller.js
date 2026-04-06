// 数据导入导出控制器
import prisma from '../../database/prisma/client.js';
import { success } from '../../utils/response.js';


import { AppError } from '../../core/app-error.js';
/**
 * 导出文章为 JSON
 */
export async function exportArticles(req, res, next) {
  try {
    const { categoryId, status } = req.query;
    const where = {};
    if (categoryId) where.categoryId = categoryId;
    if (status !== undefined) where.status = Number(status);

    const articles = await prisma.article.findMany({
      where,
      include: { tags: true, category: true },
      orderBy: { createdAt: 'desc' },
    });

    const data = articles.map(a => ({
      title: a.title,
      slug: a.slug,
      excerpt: a.excerpt,
      content: a.content,
      cover: a.cover,
      status: a.status,
      price: a.price,
      category: a.category?.slug || '',
      tags: a.tags.map(t => t.name),
      seoTitle: a.seoTitle,
      seoKeywords: a.seoKeywords,
      seoDesc: a.seoDesc,
      isTop: a.isTop,
      isRecommend: a.isRecommend,
      createdAt: a.createdAt,
    }));

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename=articles-export.json');
    res.json(data);
  } catch (err) { next(err); }
}

/**
 * 导入文章
 */
export async function importArticles(req, res, next) {
  try {
    const { articles } = req.body; // [{title, slug, content, category, tags, ...}]

    if (!articles || !Array.isArray(articles)) {
      throw AppError.badRequest('请提供文章数组');
    }

    let imported = 0;
    let skipped = 0;
    const errors = [];

    for (const item of articles) {
      try {
        if (!item.title) {
          skipped++;
          continue;
        }

        // 检查 slug 重复
        if (item.slug) {
          const exists = await prisma.article.findUnique({ where: { slug: item.slug } });
          if (exists) {
            skipped++;
            errors.push(`跳过: ${item.title} (slug 重复)`);
            continue;
          }
        }

        // 查找分类
        let categoryId = null;
        if (item.category) {
          const cat = await prisma.category.findFirst({
            where: { OR: [{ slug: item.category }, { name: item.category }] },
          });
          categoryId = cat?.id;
        }

        // 处理标签
        const tagConnect = [];
        if (item.tags && Array.isArray(item.tags)) {
          for (const tagName of item.tags) {
            const tagSlug = tagName.toLowerCase().replace(/\s+/g, '-');
            const tag = await prisma.tag.upsert({
              where: { name: tagName },
              update: {},
              create: { name: tagName, slug: tagSlug },
            });
            tagConnect.push({ id: tag.id });
          }
        }

        await prisma.article.create({
          data: {
            title: item.title,
            slug: item.slug || `imported-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            excerpt: item.excerpt || '',
            content: item.content || '',
            cover: item.cover || '',
            status: item.status || 0,
            price: item.price || 0,
            categoryId,
            seoTitle: item.seoTitle || '',
            seoKeywords: item.seoKeywords || '',
            seoDesc: item.seoDesc || '',
            isTop: item.isTop || false,
            isRecommend: item.isRecommend || false,
            authorId: req.user.id,
            tags: { connect: tagConnect },
          },
        });

        imported++;
      } catch (err) {
        skipped++;
        errors.push(`失败: ${item.title} - ${err.message}`);
      }
    }

    res.json(success({ imported, skipped, errors }, `导入完成: 成功${imported}条，跳过${skipped}条`));
  } catch (err) { next(err); }
}

/**
 * 导出分类
 */
export async function exportCategories(req, res, next) {
  try {
    const categories = await prisma.category.findMany({ orderBy: { sortOrder: 'asc' } });
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename=categories-export.json');
    res.json(categories);
  } catch (err) { next(err); }
}

/**
 * 导出会员
 */
export async function exportUsers(req, res, next) {
  try {
    const users = await prisma.user.findMany({
      include: { role: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });

    const data = users.map(u => ({
      username: u.username,
      email: u.email,
      nickname: u.nickname,
      phone: u.phone,
      company: u.company,
      role: u.role?.name,
      status: u.status,
      level: u.level,
      points: u.points,
      createdAt: u.createdAt,
    }));

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename=users-export.json');
    res.json(data);
  } catch (err) { next(err); }
}
