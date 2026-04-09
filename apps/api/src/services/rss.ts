/**
 * RSS Feed 生成器
 *
 * GET /api/v1/rss → 返回 RSS 2.0 XML
 */
import { Hono } from 'hono'

export const rssRoutes = new Hono()
  .get('/', async (c) => {
    const { prisma } = await import('@dotcms/db')
    const siteUrl = process.env.SITE_URL || 'http://localhost:3001'
    const siteName = 'DotCMS'

    const articles = await prisma.article.findMany({
      where: { status: 1, deletedAt: null },
      orderBy: { publishedAt: 'desc' },
      take: 20,
      select: {
        title: true, slug: true, excerpt: true, content: true,
        publishedAt: true, createdAt: true, author: { select: { nickname: true } },
      },
    })

    const lastBuildDate = articles[0]?.publishedAt || new Date()

    let xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${escapeXml(siteName)}</title>
  <link>${siteUrl}</link>
  <description>${escapeXml(siteName)} — RSS Feed</description>
  <language>zh-cn</language>
  <lastBuildDate>${lastBuildDate.toUTCString()}</lastBuildDate>
  <atom:link href="${siteUrl}/api/v1/rss" rel="self" type="application/rss+xml"/>
`

    for (const article of articles) {
      const pubDate = article.publishedAt || article.createdAt
      const link = `${siteUrl}/articles/${article.slug}`
      const description = article.excerpt || stripHtml(article.content).slice(0, 300)

      xml += `  <item>
    <title>${escapeXml(article.title)}</title>
    <link>${link}</link>
    <guid isPermaLink="true">${link}</guid>
    <description>${escapeXml(description)}</description>
    <author>${escapeXml(article.author?.nickname || 'DotCMS')}</author>
    <pubDate>${pubDate.toUTCString()}</pubDate>
  </item>
`
    }

    xml += `</channel>
</rss>`

    return new Response(xml, {
      headers: {
        'Content-Type': 'application/rss+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=600',
      },
    })
  })

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
}
