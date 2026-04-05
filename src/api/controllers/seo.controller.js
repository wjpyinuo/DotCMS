// SEO 模块 — 结构化数据 + 重定向管理
import prisma from '../../database/prisma/client.js';
import { success, paginate } from '../../utils/response.js';


// ========== 重定向管理 ==========

/**
 * 获取重定向列表
 */
export async function listRedirects(req, res, next) {
  try {
    const { page = 1, pageSize = 50, keyword } = req.query;
    const where = {};
    if (keyword) {
      where.OR = [
        { source: { contains: keyword } },
        { target: { contains: keyword } },
      ];
    }
    const [list, total] = await Promise.all([
      prisma.redirect.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.redirect.count({ where }),
    ]);
    res.json(paginate(list, total, page, pageSize));
  } catch (err) { next(err); }
}

/**
 * 创建重定向
 */
export async function createRedirect(req, res, next) {
  try {
    const { source, target, statusCode = 301, isActive = true } = req.body;
    if (!source || !target) {
      return res.status(400).json({ code: 400, message: '源路径和目标路径不能为空' });
    }
    const existing = await prisma.redirect.findUnique({ where: { source } });
    if (existing) {
      return res.status(400).json({ code: 400, message: '该源路径已存在重定向规则' });
    }
    const redirect = await prisma.redirect.create({
      data: { source, target, statusCode: Number(statusCode), isActive },
    });
    res.status(201).json(success(redirect, '创建成功'));
  } catch (err) { next(err); }
}

/**
 * 更新重定向
 */
export async function updateRedirect(req, res, next) {
  try {
    const { id } = req.params;
    const { source, target, statusCode, isActive } = req.body;
    const data = {};
    if (source !== undefined) data.source = source;
    if (target !== undefined) data.target = target;
    if (statusCode !== undefined) data.statusCode = Number(statusCode);
    if (isActive !== undefined) data.isActive = isActive;
    const redirect = await prisma.redirect.update({ where: { id: Number(id) }, data });
    res.json(success(redirect, '更新成功'));
  } catch (err) { next(err); }
}

/**
 * 删除重定向
 */
export async function removeRedirect(req, res, next) {
  try {
    await prisma.redirect.delete({ where: { id: Number(req.params.id) } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}

// ========== 结构化数据生成 ==========

/**
 * 生成文章的 JSON-LD 结构化数据
 */
export function generateArticleSchema(article, siteUrl) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.excerpt || article.seoDesc || '',
    image: article.cover ? [article.cover] : [],
    datePublished: article.createdAt,
    dateModified: article.updatedAt,
    author: {
      '@type': 'Person',
      name: article.author?.nickname || '管理员',
    },
    publisher: {
      '@type': 'Organization',
      name: article.siteName || 'WebBuilder CMS',
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `${siteUrl}/articles/${article.slug}`,
    },
  };
}

/**
 * 生成产品的 JSON-LD 结构化数据
 */
export function generateProductSchema(product, siteUrl) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    description: product.excerpt || '',
    image: product.cover ? [product.cover] : [],
    sku: product.sku || '',
    brand: {
      '@type': 'Brand',
      name: product.siteName || 'WebBuilder CMS',
    },
    offers: {
      '@type': 'Offer',
      price: product.price || 0,
      priceCurrency: 'CNY',
      availability: product.stock > 0
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      url: `${siteUrl}/products/${product.slug}`,
    },
  };
}

/**
 * 生成面包屑结构化数据
 */
export function generateBreadcrumbSchema(items, siteUrl) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: siteUrl + item.url,
    })),
  };
}

/**
 * 生成网站信息结构化数据
 */
export function generateWebsiteSchema(siteName, siteUrl) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: siteName,
    url: siteUrl,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${siteUrl}/search?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
}
