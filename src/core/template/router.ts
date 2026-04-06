// 前台模板渲染路由
import express from 'express';
import prisma from '../../database/prisma/client.js';
import { checkInstallation } from '../installer/check.js';
import { getConfig } from '../config.js';

const router = express.Router();

// 获取当前主题名
async function getActiveTheme() {
  return await getConfig('theme.active', 'default');
}

// 通用模板数据
async function getTemplateData() {
  const [siteName, siteLogo, siteIcp, siteCopyright, navs, links] = await Promise.all([
    getConfig('site.name', '我的网站'),
    getConfig('site.logo', ''),
    getConfig('site.icp', ''),
    getConfig('site.copyright', ''),
    prisma.navigation.findMany(),
    prisma.link.findMany({ where: { status: 1 }, orderBy: { sortOrder: 'asc' } }),
  ]);

  const headerNav = navs.find(n => n.location === 'header');
  const footerNav = navs.find(n => n.location === 'footer');

  return {
    site: {
      name: siteName,
      logo: siteLogo,
      icp: siteIcp,
      copyright: siteCopyright,
    },
    headerNav: headerNav ? JSON.parse(headerNav.items) : [],
    footerNav: footerNav ? JSON.parse(footerNav.items) : [],
    links,
  };
}

// 首页
router.get('/', async (req, res) => {
  try {
    const theme = await getActiveTheme();
    const data = await getTemplateData();

    // 获取首页
    const homePage = await prisma.page.findFirst({ where: { isHome: true } });

    // 获取推荐文章
    const articles = await prisma.article.findMany({
      where: { status: 1 },
      orderBy: [{ isTop: 'desc' }, { createdAt: 'desc' }],
      take: 10,
      include: { category: true },
    });

    // 获取推荐产品
    const products = await prisma.article.findMany({
      where: { status: 1, isRecommend: true },
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: { category: true },
    });

    res.render(`${theme}/index`, {
      ...data,
      page: homePage,
      articles,
      products,
      title: data.site.name,
    });
  } catch (err) {
    res.status(500).send(process.env.NODE_ENV === 'production' ? '服务器内部错误' : '模板渲染错误: ' + err.message);
  }
});

// 文章列表
router.get('/articles', async (req, res) => {
  try {
    const theme = await getActiveTheme();
    const data = await getTemplateData();
    const { page = 1, categoryId } = req.query;
    const pageSize = 12;

    const where = { status: 1 };
    if (categoryId) where.categoryId = categoryId;

    const [articles, total] = await Promise.all([
      prisma.article.findMany({
        where,
        orderBy: [{ isTop: 'desc' }, { createdAt: 'desc' }],
        skip: (Number(page) - 1) * pageSize,
        take: pageSize,
        include: { category: true, author: { select: { nickname: true } } },
      }),
      prisma.article.count({ where }),
    ]);

    const categories = await prisma.category.findMany({ where: { type: 'article' } });

    res.render(`${theme}/articles`, {
      ...data,
      articles,
      categories,
      currentCategory: categoryId,
      pagination: { page: Number(page), pageSize, total, totalPages: Math.ceil(total / pageSize) },
      title: '文章列表',
    });
  } catch (err) {
    res.status(500).send(process.env.NODE_ENV === 'production' ? '服务器内部错误' : '模板渲染错误: ' + err.message);
  }
});

// 文章详情
router.get('/articles/:slug', async (req, res) => {
  try {
    const theme = await getActiveTheme();
    const data = await getTemplateData();

    const article = await prisma.article.findFirst({
      where: { slug: req.params.slug, status: 1 },
      include: { category: true, author: { select: { nickname: true, avatar: true } }, tags: true },
    });

    if (!article) return res.status(404).render(`${theme}/404`, { ...data, title: '页面不存在' });

    // 增加浏览量
    await prisma.article.update({
      where: { id: article.id },
      data: { viewCount: { increment: 1 } },
    });

    // 相关文章
    const related = await prisma.article.findMany({
      where: { categoryId: article.categoryId, status: 1, id: { not: article.id } },
      take: 5,
      orderBy: { createdAt: 'desc' },
    });

    res.render(`${theme}/article-detail`, {
      ...data,
      article,
      related,
      title: article.seoTitle || article.title,
      seo: {
        title: article.seoTitle || article.title,
        keywords: article.seoKeywords,
        description: article.seoDesc || article.excerpt,
      },
    });
  } catch (err) {
    res.status(500).send(process.env.NODE_ENV === 'production' ? '服务器内部错误' : '模板渲染错误: ' + err.message);
  }
});

// 页面（关于我们、联系我们等）
router.get('/pages/:slug', async (req, res) => {
  try {
    const theme = await getActiveTheme();
    const data = await getTemplateData();

    const page = await prisma.page.findFirst({
      where: { slug: req.params.slug, status: 1 },
    });

    if (!page) return res.status(404).render(`${theme}/404`, { ...data, title: '页面不存在' });

    res.render(`${theme}/page`, {
      ...data,
      page,
      title: page.seoTitle || page.title,
      seo: {
        title: page.seoTitle || page.title,
        keywords: page.seoKeywords,
        description: page.seoDesc,
      },
    });
  } catch (err) {
    res.status(500).send(process.env.NODE_ENV === 'production' ? '服务器内部错误' : '模板渲染错误: ' + err.message);
  }
});

// 产品列表
router.get('/products', async (req, res) => {
  try {
    const theme = await getActiveTheme();
    const data = await getTemplateData();
    const { page = 1, categoryId } = req.query;
    const pageSize = 12;

    const where = { status: 1 };
    // 获取产品分类下的文章
    const productCats = await prisma.category.findMany({ where: { type: 'product' } });
    if (productCats.length > 0) {
      const catIds = categoryId
        ? [categoryId]
        : productCats.map(c => c.id);
      where.categoryId = { in: catIds };
    }

    const [products, total] = await Promise.all([
      prisma.article.findMany({
        where,
        orderBy: [{ isRecommend: 'desc' }, { createdAt: 'desc' }],
        skip: (Number(page) - 1) * pageSize,
        take: pageSize,
        include: { category: true },
      }),
      prisma.article.count({ where }),
    ]);

    res.render(`${theme}/products`, {
      ...data,
      products,
      categories: productCats,
      currentCategory: categoryId,
      pagination: { page: Number(page), pageSize, total, totalPages: Math.ceil(total / pageSize) },
      title: '产品中心',
    });
  } catch (err) {
    res.status(500).send(process.env.NODE_ENV === 'production' ? '服务器内部错误' : '模板渲染错误: ' + err.message);
  }
});

// Sitemap
router.get('/sitemap.xml', async (req, res) => {
  try {
    const siteUrl = await getConfig('site.url', `http://${req.hostname}`);

    const [articles, pages] = await Promise.all([
      prisma.article.findMany({ where: { status: 1 }, select: { slug: true, updatedAt: true } }),
      prisma.page.findMany({ where: { status: 1 }, select: { slug: true, updatedAt: true } }),
    ]);

    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

    xml += `  <url><loc>${siteUrl}/</loc><priority>1.0</priority></url>\n`;

    for (const a of articles) {
      xml += `  <url><loc>${siteUrl}/articles/${a.slug}</loc><lastmod>${a.updatedAt.toISOString()}</lastmod><priority>0.8</priority></url>\n`;
    }
    for (const p of pages) {
      xml += `  <url><loc>${siteUrl}/pages/${p.slug}</loc><lastmod>${p.updatedAt.toISOString()}</lastmod><priority>0.6</priority></url>\n`;
    }

    xml += '</urlset>';
    res.set('Content-Type', 'application/xml');
    res.send(xml);
  } catch (err) {
    res.status(500).send('');
  }
});

// Robots.txt
router.get('/robots.txt', async (req, res) => {
  try {
    const siteUrl = await getConfig('site.url', `http://${req.hostname}`);
    const robots = `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api\n\nSitemap: ${siteUrl}/sitemap.xml`;
    res.set('Content-Type', 'text/plain');
    res.send(robots);
  } catch (err) {
    res.status(500).send('');
  }
});

// ========== 会员页面 ==========

// 登录页
router.get('/member/login', async (req, res) => {
  const theme = await getActiveTheme();
  const data = await getTemplateData();
  res.render(`${theme}/member/login`, { ...data, title: '会员登录' });
});

// 注册页
router.get('/member/register', async (req, res) => {
  const enableReg = await getConfig('member.enable_register', '1');
  if (enableReg !== '1') return res.status(403).send('注册功能已关闭');
  const theme = await getActiveTheme();
  const data = await getTemplateData();
  res.render(`${theme}/member/register`, { ...data, title: '会员注册' });
});

// 会员中心（需登录，通过前端 JS 检查 token）
router.get('/member', async (req, res) => {
  const theme = await getActiveTheme();
  const data = await getTemplateData();
  res.render(`${theme}/member/index`, { ...data, title: '会员中心' });
});

router.get('/member/profile', async (req, res) => {
  const theme = await getActiveTheme();
  const data = await getTemplateData();
  res.render(`${theme}/member/profile`, { ...data, title: '个人资料' });
});

router.get('/member/favorites', async (req, res) => {
  const theme = await getActiveTheme();
  const data = await getTemplateData();
  res.render(`${theme}/member/favorites`, { ...data, title: '我的收藏' });
});

router.get('/member/inquiries', async (req, res) => {
  const theme = await getActiveTheme();
  const data = await getTemplateData();
  res.render(`${theme}/member/inquiries`, { ...data, title: '我的询价' });
});

router.get('/member/points', async (req, res) => {
  const theme = await getActiveTheme();
  const data = await getTemplateData();
  res.render(`${theme}/member/points`, { ...data, title: '积分记录' });
});

router.get('/member/messages', async (req, res) => {
  const theme = await getActiveTheme();
  const data = await getTemplateData();
  res.render(`${theme}/member/messages`, { ...data, title: '我的消息' });
});

// ========== 抽奖活动页面 ==========
router.get('/lottery/:id', async (req, res) => {
  try {
    const theme = await getActiveTheme();
    const data = await getTemplateData();

    const activity = await prisma.lotteryActivity.findUnique({
      where: { id: req.params.id },
      include: {
        prizes: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });

    if (!activity || activity.status !== 1) {
      return res.status(404).render(`${theme}/404`, { ...data, title: '活动不存在' });
    }

    res.render(`${theme}/lottery`, {
      ...data,
      activity,
      title: activity.name,
    });
  } catch (err) {
    res.status(500).send(process.env.NODE_ENV === 'production' ? '服务器内部错误' : '模板渲染错误: ' + err.message);
  }
});

export { router as templateRouter };
