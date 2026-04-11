/**
 * 内容导入服务
 *
 * 支持: CSV / JSON / WordPress WXR (XML)
 * 路由: POST /api/v1/import/:format
 */
import { Hono } from 'hono'
import { authGuard, requirePermission } from '../middleware/auth'
import { prisma } from '../utils/prisma-client'
import { logger } from '../utils/logger'
import { AppError } from '../utils/errors'

// ===== CSV 解析 =====

function parseCSV(text: string): Record<string, string>[] {
  const lines = text.split('\n').filter(l => l.trim())
  if (lines.length < 2) return []

  const headers = parseCSVLine(lines[0])
  return lines.slice(1).map(line => {
    const values = parseCSVLine(line)
    const row: Record<string, string> = {}
    headers.forEach((h, i) => { row[h.trim()] = (values[i] || '').trim() })
    return row
  })
}

function parseCSVLine(line: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { current += '"'; i++ }
      else if (ch === '"') inQuotes = false
      else current += ch
    } else {
      if (ch === '"') inQuotes = true
      else if (ch === ',') { result.push(current); current = '' }
      else current += ch
    }
  }
  result.push(current)
  return result
}

// ===== WXR (WordPress XML) 解析 =====

function parseWXR(xml: string): Array<{ title: string; content: string; excerpt: string; status: string; slug: string; date: string }> {
  const items: Array<{ title: string; content: string; excerpt: string; status: string; slug: string; date: string }> = []

  const itemRegex = /<item>([\s\S]*?)<\/item>/g
  let match: RegExpExecArray | null

  while ((match = itemRegex.exec(xml)) !== null) {
    const item = match[1]
    const getTag = (tag: string) => {
      const m = item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))
      return m ? m[1].trim() : ''
    }

    const postType = getTag('wp:post_type')
    if (postType !== 'post' && postType !== 'page') continue

    items.push({
      title: getTag('title'),
      content: getTag('content:encoded'),
      excerpt: getTag('excerpt:encoded'),
      status: getTag('wp:status') === 'publish' ? '1' : '0',
      slug: getTag('wp:post_name'),
      date: getTag('wp:post_date'),
    })
  }

  return items
}

// ===== 路由 =====

export const importRoutes = new Hono()
  // CSV 导入文章
  .post('/csv', authGuard, requirePermission('article:create'), async (c) => {
    const body = await c.req.parseBody()
    const file = body['file'] as File
    if (!file) throw AppError.badRequest('请选择 CSV 文件')

    const text = await file.text()
    const rows = parseCSV(text)

    if (rows.length === 0) throw AppError.badRequest('CSV 文件为空或格式错误')

    const user = c.get('user')
    let imported = 0

    for (const row of rows) {
      const title = row['title'] || row['标题']
      if (!title) continue

      await prisma.article.create({
        data: {
          title,
          slug: row['slug'] || title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-'),
          content: row['content'] || row['内容'] || '',
          excerpt: row['excerpt'] || row['摘要'] || '',
          status: parseInt(row['status'] || '0'),
          authorId: user.id,
          seoTitle: row['seo_title'] || '',
          seoKeywords: row['seo_keywords'] || '',
          seoDesc: row['seo_desc'] || '',
        },
      })
      imported++
    }

    logger.info(`[Import] CSV 导入 ${imported} 篇文章`)
    return c.json({ code: 200, message: `成功导入 ${imported} 篇文章`, data: { imported, total: rows.length } })
  })

  // JSON 导入
  .post('/json', authGuard, requirePermission('article:create'), async (c) => {
    const body = await c.req.json()
    const items = Array.isArray(body) ? body : body.items || []

    if (items.length === 0) throw AppError.badRequest('JSON 数据为空')

    const user = c.get('user')
    let imported = 0

    for (const item of items) {
      if (!item.title) continue

      await prisma.article.create({
        data: {
          title: item.title,
          slug: item.slug || item.title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-'),
          content: item.content || '',
          excerpt: item.excerpt || '',
          status: item.status ?? 0,
          authorId: user.id,
          cover: item.cover || '',
          seoTitle: item.seoTitle || '',
          seoKeywords: item.seoKeywords || '',
          seoDesc: item.seoDesc || '',
        },
      })
      imported++
    }

    logger.info(`[Import] JSON 导入 ${imported} 篇文章`)
    return c.json({ code: 200, message: `成功导入 ${imported} 篇文章`, data: { imported, total: items.length } })
  })

  // WordPress WXR 导入
  .post('/wxr', authGuard, requirePermission('article:create'), async (c) => {
    const body = await c.req.parseBody()
    const file = body['file'] as File
    if (!file) throw AppError.badRequest('请选择 WXR/XML 文件')

    const xml = await file.text()
    const items = parseWXR(xml)

    if (items.length === 0) throw AppError.badRequest('WXR 文件中未找到文章')

    const user = c.get('user')
    let imported = 0

    for (const item of items) {
      if (!item.title) continue

      await prisma.article.create({
        data: {
          title: item.title,
          slug: item.slug || item.title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-'),
          content: item.content,
          excerpt: item.excerpt,
          status: item.status === '1' ? 1 : 0,
          authorId: user.id,
          publishedAt: item.date ? new Date(item.date) : null,
        },
      })
      imported++
    }

    logger.info(`[Import] WXR 导入 ${imported} 篇文章`)
    return c.json({ code: 200, message: `成功导入 ${imported} 篇文章`, data: { imported, total: items.length } })
  })
