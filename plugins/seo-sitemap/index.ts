import fs from 'fs'
import path from 'path'

const SITEMAP_PATH = path.resolve('./uploads/sitemap.xml')

async function generate(prisma: any, logger: any) {
  try {
    const siteUrl = process.env.SITE_URL || 'http://localhost:3000'
    const [articles, pages, categories] = await Promise.all([
      prisma.article.findMany({ where: { status: 1 }, select: { slug: true, updatedAt: true }, take: 1000 }),
      prisma.page.findMany({ where: { status: 1 }, select: { slug: true, updatedAt: true } }),
      prisma.category.findMany({ select: { slug: true } }),
    ])
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    xml += `  <url><loc>${siteUrl}/</loc><priority>1.0</priority></url>\n`
    for (const a of articles) xml += `  <url><loc>${siteUrl}/articles/${a.slug}</loc><lastmod>${a.updatedAt.toISOString()}</lastmod><priority>0.8</priority></url>\n`
    for (const p of pages) xml += `  <url><loc>${siteUrl}/pages/${p.slug}</loc><lastmod>${p.updatedAt.toISOString()}</lastmod><priority>0.6</priority></url>\n`
    xml += '</urlset>'
    const dir = path.dirname(SITEMAP_PATH)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(SITEMAP_PATH, xml)
    logger.info(`[SEO-Sitemap] 已更新 (${articles.length} 文章, ${pages.length} 页面)`)
  } catch (err: any) { logger.error('[SEO-Sitemap] 失败:', err.message) }
}

let timer: any = null
function debounced(prisma: any, logger: any) {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => generate(prisma, logger), 2000)
}

export default {
  async install({ hook, logger, prisma }: any) {
    for (const ev of ['article.create', 'article.update', 'article.delete']) {
      hook(ev, 'seo-sitemap', async (data: any, ctx: any) => { debounced(ctx.prisma || prisma, logger); return data }, 20)
    }
    await generate(prisma, logger)
    logger.info('[SEO-Sitemap] 已加载')
  },
}
