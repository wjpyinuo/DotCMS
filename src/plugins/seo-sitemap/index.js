/**
 * SEO Sitemap 自动生成插件
 *
 * 当文章或页面发生变更时，自动重新生成 sitemap.xml
 * 避免手动维护站点地图
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../../..');
const SITEMAP_PATH = path.join(ROOT, 'uploads', 'sitemap.xml');

async function generateSitemap(prisma, logger) {
  try {
    const siteUrl = process.env.SITE_URL || 'http://localhost:3000';
    const now = new Date().toISOString().split('T')[0];

    // 获取已发布的文章
    const articles = await prisma.article.findMany({
      where: { status: 1 },
      select: { slug: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
      take: 1000,
    });

    // 获取已发布的页面
    const pages = await prisma.page.findMany({
      where: { status: 1 },
      select: { slug: true, updatedAt: true },
    });

    // 获取分类
    const categories = await prisma.category.findMany({
      where: { type: 'article' },
      select: { slug: true, updatedAt: true },
    });

    // 生成 XML
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

    // 首页
    xml += `  <url>\n    <loc>${siteUrl}/</loc>\n    <lastmod>${now}</lastmod>\n    <priority>1.0</priority>\n  </url>\n`;

    // 文章
    for (const article of articles) {
      const lastmod = article.updatedAt.toISOString().split('T')[0];
      xml += `  <url>\n    <loc>${siteUrl}/article/${article.slug}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <priority>0.8</priority>\n  </url>\n`;
    }

    // 页面
    for (const page of pages) {
      const lastmod = page.updatedAt.toISOString().split('T')[0];
      xml += `  <url>\n    <loc>${siteUrl}/${page.slug}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <priority>0.7</priority>\n  </url>\n`;
    }

    // 分类
    for (const cat of categories) {
      xml += `  <url>\n    <loc>${siteUrl}/articles/${cat.slug}</loc>\n    <lastmod>${now}</lastmod>\n    <priority>0.6</priority>\n  </url>\n`;
    }

    xml += '</urlset>';

    // 确保目录存在
    const dir = path.dirname(SITEMAP_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    fs.writeFileSync(SITEMAP_PATH, xml, 'utf-8');
    logger.info(`[SEO-Sitemap] Sitemap 已更新 (${articles.length} 文章, ${pages.length} 页面)`);
  } catch (err) {
    logger.error('[SEO-Sitemap] 生成失败:', err.message);
  }
}

// 防抖：多次触发只执行一次
let timer = null;
function debouncedGenerate(prisma, logger) {
  clearTimeout(timer);
  timer = setTimeout(() => generateSitemap(prisma, logger), 2000);
}

export default {
  async install({ hook, logger, prisma }) {
    // 文章变更时重新生成
    for (const event of ['article.create', 'article.update', 'article.delete']) {
      hook(event, 'seo-sitemap', async (data, ctx) => {
        debouncedGenerate(ctx.prisma || prisma, logger);
        return data;
      }, 20); // 低优先级，不影响主流程
    }

    // 页面变更时重新生成
    for (const event of ['page.create', 'page.update']) {
      hook(event, 'seo-sitemap', async (data, ctx) => {
        debouncedGenerate(ctx.prisma || prisma, logger);
        return data;
      }, 20);
    }

    // 启动时生成一次
    await generateSitemap(prisma, logger);
    logger.info('[SEO-Sitemap] 插件已加载');
  },
};
