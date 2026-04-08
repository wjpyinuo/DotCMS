/**
 * 前台模板 SSR 路由 — Nuxt 3 将替代此模块
 * 保留兼容层，供渐进式迁移使用
 */
import { Hono } from 'hono'

export function templateRoutes() {
  return new Hono()
    .get('/sitemap.xml', async (c) => {
      const { prisma } = await import('@dotcms/db')
      const siteUrl = process.env.SITE_URL || `http://${c.req.header('host')}`

      const [articles, pages] = await Promise.all([
        prisma.article.findMany({ where: { status: 1 }, select: { slug: true, updatedAt: true } }),
        prisma.page.findMany({ where: { status: 1 }, select: { slug: true, updatedAt: true } }),
      ])

      let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
      xml += `  <url><loc>${siteUrl}/</loc><priority>1.0</priority></url>\n`
      for (const a of articles) xml += `  <url><loc>${siteUrl}/articles/${a.slug}</loc><lastmod>${a.updatedAt.toISOString()}</lastmod><priority>0.8</priority></url>\n`
      for (const p of pages) xml += `  <url><loc>${siteUrl}/pages/${p.slug}</loc><lastmod>${p.updatedAt.toISOString()}</lastmod><priority>0.6</priority></url>\n`
      xml += '</urlset>'

      c.header('Content-Type', 'application/xml')
      return c.body(xml)
    })
    .get('/robots.txt', (c) => {
      const siteUrl = process.env.SITE_URL || `http://${c.req.header('host')}`
      c.header('Content-Type', 'text/plain')
      return c.body(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api\n\nSitemap: ${siteUrl}/sitemap.xml`)
    })
}
