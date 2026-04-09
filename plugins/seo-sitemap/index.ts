import fs from 'fs'
import path from 'path'
import type { DotPlugin, PluginContext } from '@dotcms/shared'

const SITEMAP_PATH = path.resolve('./uploads/sitemap.xml')

async function generate(ctx: PluginContext) {
  try {
    const siteUrl = (ctx.config.siteUrl as string) || process.env.SITE_URL || 'http://localhost:3000'
    const [articles, pages] = await Promise.all([
      ctx.prisma.article.findMany({
        where: { status: 1 },
        select: { slug: true, updatedAt: true },
        take: 1000,
      }),
      ctx.prisma.page.findMany({
        where: { status: 1 },
        select: { slug: true, updatedAt: true },
      }),
    ])

    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    xml += `  <url><loc>${siteUrl}/</loc><priority>1.0</priority></url>\n`
    for (const a of articles) {
      xml += `  <url><loc>${siteUrl}/articles/${a.slug}</loc><lastmod>${a.updatedAt.toISOString()}</lastmod><priority>0.8</priority></url>\n`
    }
    for (const p of pages) {
      xml += `  <url><loc>${siteUrl}/pages/${p.slug}</loc><lastmod>${p.updatedAt.toISOString()}</lastmod><priority>0.6</priority></url>\n`
    }
    xml += '</urlset>'

    const dir = path.dirname(SITEMAP_PATH)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(SITEMAP_PATH, xml)

    ctx.logger.info(`[SEO-Sitemap] 已更新 (${articles.length} 文章, ${pages.length} 页面)`)
  } catch (err: any) {
    ctx.logger.error('[SEO-Sitemap] 失败:', err.message)
  }
}

let timer: ReturnType<typeof setTimeout> | null = null

function debounced(ctx: PluginContext) {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => generate(ctx), 2000)
}

const manifest = {
  name: 'seo-sitemap',
  version: '1.0.0',
  description: '自动生成 sitemap.xml',
  engines: { dotcms: '>=4.0.0' },
}

export default {
  manifest,

  async install(ctx: PluginContext) {
    for (const ev of ['article.create', 'article.update', 'article.delete']) {
      ctx.hook(ev, 'seo-sitemap', async (data: any) => {
        debounced(ctx)
        return data
      }, 20)
    }

    await generate(ctx)
    ctx.logger.info('[SEO-Sitemap] 已加载')
  },
} satisfies DotPlugin
