/**
 * AI 自动翻译服务
 *
 * 支持: MiMo / 通义千问 / DeepSeek
 * 路由: POST /api/v1/auto-translate
 */
import { Hono } from 'hono'
import { z } from 'zod'
import { zValidator } from '@hono/zod-validator'
import { ulidSchema } from '@dotcms/shared/schemas'
import { prisma } from '../utils/prisma-client'
import { authGuard } from '../middleware/auth'
import { logger } from '../utils/logger'
import { AppError, errorMessage } from '../utils/errors'

const translateSchema = z.object({
  contentType: z.enum(['article', 'page']),
  contentId: ulidSchema,
  targetLocale: z.string().min(2).max(10),
  fields: z.array(z.enum(['title', 'excerpt', 'content'])).default(['title', 'excerpt', 'content']),
})

const batchTranslateSchema = z.object({
  contentType: z.enum(['article', 'page']),
  contentIds: z.array(ulidSchema).min(1).max(20),
  targetLocale: z.string().min(2).max(10),
})

// ===== AI 翻译 =====

async function aiTranslate(text: string, from: string, to: string): Promise<string> {
  if (!text || text.trim().length === 0) return text

  const langNames: Record<string, string> = {
    'zh-CN': '中文', 'en-US': 'English', 'ja': '日本語', 'ko': '한국어',
    'fr': 'Français', 'de': 'Deutsch', 'es': 'Español', 'pt': 'Português',
    'ru': 'Русский', 'ar': 'العربية',
  }

  const fromLang = langNames[from] || from
  const toLang = langNames[to] || to
  const prompt = `请将以下${fromLang}文本翻译为${toLang}，只输出翻译结果，不要添加任何解释或引号：\n\n${text}`

  // 选择可用的 AI 提供商
  const providers = [
    { name: 'mimo', key: 'MIMO_API_KEY', url: 'https://api.xiaoai.mi.com/v1/chat/completions', model: 'MiMo-v2-pro' },
    { name: 'deepseek', key: 'DEEPSEEK_API_KEY', url: 'https://api.deepseek.com/v1/chat/completions', model: 'deepseek-chat' },
    { name: 'tongyi', key: 'TONGYI_API_KEY', url: 'https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation', model: 'qwen-turbo' },
  ]

  for (const p of providers) {
    if (!process.env[p.key]) continue
    try {
      let result: string
      if (p.name === 'tongyi') {
        const res = await fetch(p.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env[p.key]}` },
          body: JSON.stringify({ model: p.model, input: { messages: [{ role: 'user', content: prompt }] }, parameters: { max_tokens: 2000 } }),
        })
        const data = await res.json() as Record<string, unknown>
        result = data.output?.text || ''
      } else {
        const res = await fetch(p.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env[p.key]}` },
          body: JSON.stringify({ model: p.model, messages: [{ role: 'user', content: prompt }], max_tokens: 2000, temperature: 0.3 }),
        })
        const data = await res.json() as Record<string, unknown>
        result = data.choices?.[0]?.message?.content || ''
      }
      if (result) return result.trim()
    } catch (err: unknown) {
      logger.warn(`[AutoTranslate] ${p.name} 翻译失败: ${errorMessage(err)}`)
    }
  }

  throw AppError.internal('无可用的 AI 翻译服务，请配置 MIMO_API_KEY / DEEPSEEK_API_KEY / TONGYI_API_KEY')
}

// ===== 路由 =====

export const autoTranslateRoutes = new Hono()
  // 翻译单篇内容
  .post('/', authGuard, zValidator('json', translateSchema), async (c) => {
    const { contentType, contentId, targetLocale, fields } = c.req.valid('json')

    // 获取原始内容
    let original: unknown
    if (contentType === 'article') {
      original = await prisma.article.findFirst({
        where: { id: contentId },
        select: { title: true, excerpt: true, content: true },
      })
    } else {
      original = await prisma.page.findFirst({
        where: { id: contentId },
        select: { title: true, content: true },
      })
    }
    if (!original) throw AppError.notFound('内容不存在')

    const sourceLocale = 'zh-CN'
    const translated: Record<string, string> = {}

    for (const field of fields) {
      const value = (original as Record<string, unknown>)[field]
      if (value) {
        translated[field] = await aiTranslate(value, sourceLocale, targetLocale)
      }
    }

    // 保存翻译
    const translation = await prisma.translation.upsert({
      where: { contentType_contentId_locale: { contentType, contentId, locale: targetLocale } },
      create: {
        contentType,
        contentId,
        locale: targetLocale,
        title: translated.title || '',
        excerpt: translated.excerpt || '',
        content: translated.content || '',
      },
      update: {
        ...(translated.title && { title: translated.title }),
        ...(translated.excerpt && { excerpt: translated.excerpt }),
        ...(translated.content && { content: translated.content }),
      },
    })

    logger.info(`[AutoTranslate] ${contentType}:${contentId} → ${targetLocale}`)
    return c.json({ code: 200, message: '翻译完成', data: translation })
  })

  // 批量翻译
  .post('/batch', authGuard, zValidator('json', batchTranslateSchema), async (c) => {
    const { contentType, contentIds, targetLocale } = c.req.valid('json')

    const results: Array<{ id: string; status: string }> = []

    for (const id of contentIds) {
      try {
        let original: unknown
        if (contentType === 'article') {
          original = await prisma.article.findFirst({ where: { id }, select: { title: true, excerpt: true, content: true } })
        } else {
          original = await prisma.page.findFirst({ where: { id }, select: { title: true, content: true } })
        }
        if (!original) { results.push({ id, status: 'not_found' }); continue }

        const sourceLocale = 'zh-CN'
        const translated: Record<string, string> = {}

        for (const field of ['title', 'excerpt', 'content']) {
          const value = (original as Record<string, unknown>)[field]
          if (value) translated[field] = await aiTranslate(value, sourceLocale, targetLocale)
        }

        await prisma.translation.upsert({
          where: { contentType_contentId_locale: { contentType, contentId: id, locale: targetLocale } },
          create: { contentType, contentId: id, locale: targetLocale, ...translated },
          update: translated,
        })

        results.push({ id, status: 'ok' })
      } catch (err: unknown) {
        results.push({ id, status: `error: ${errorMessage(err)}` })
      }
    }

    return c.json({ code: 200, message: `批量翻译完成: ${results.filter(r => r.status === 'ok').length}/${results.length}`, data: results })
  })
