/**
 * AI 内容助手插件
 *
 * 文章创建/更新时自动：
 * - 生成 SEO 标题、关键词、描述
 * - 生成文章摘要（excerpt）
 * - 从标题生成 slug
 * - 可选：将 SEO 内容翻译为英文
 *
 * 支持 OpenAI / DeepSeek / 任何 OpenAI 兼容接口
 * 环境变量：
 *   AI_API_KEY    — API 密钥（必填）
 *   AI_BASE_URL   — 自定义接口地址（可选，默认 https://api.openai.com/v1）
 *   AI_MODEL      — 模型名称（可选，插件 config 优先）
 */
import type { DotPlugin, PluginContext } from '@dotcms/shared'

// ─── 类型 ───────────────────────────────────────────────

interface AiConfig {
  provider: 'openai' | 'deepseek' | 'custom'
  model: string
  autoSeo: boolean
  autoExcerpt: boolean
  autoTranslate: boolean
  language: string
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

interface SeoResult {
  seoTitle: string
  seoKeywords: string
  seoDesc: string
  excerpt?: string
  slug?: string
  seoTitleEn?: string
  seoKeywordsEn?: string
  seoDescEn?: string
}

// ─── 工具函数 ────────────────────────────────────────────

/** 从标题生成 URL 友好的 slug */
function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[\s]+/g, '-')
    .replace(/[^\w\u4e00-\u9fff-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120)
}

/** 去除 HTML 标签，提取纯文本 */
function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&\w+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 截取前 N 字符用于上下文 */
function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  return text.slice(0, max) + '...'
}

// ─── AI 调用 ─────────────────────────────────────────────

const PROVIDER_URLS: Record<string, string> = {
  openai: 'https://api.openai.com/v1',
  deepseek: 'https://api.deepseek.com/v1',
  custom: '',
}

async function callAi(
  messages: ChatMessage[],
  config: AiConfig,
  ctx: PluginContext
): Promise<string> {
  const apiKey = process.env.AI_API_KEY
  if (!apiKey) {
    throw new Error('AI_API_KEY 未配置')
  }

  const baseUrl =
    process.env.AI_BASE_URL ||
    PROVIDER_URLS[config.provider] ||
    PROVIDER_URLS.openai

  const model = process.env.AI_MODEL || config.model

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.3,
      max_tokens: 1024,
    }),
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`AI API 错误 ${res.status}: ${text}`)
  }

  const json = (await res.json()) as {
    choices: { message: { content: string } }[]
  }

  return json.choices?.[0]?.message?.content?.trim() || ''
}

// ─── 提示词模板 ──────────────────────────────────────────

function buildSeoPrompt(title: string, content: string, lang: string): ChatMessage[] {
  return [
    {
      role: 'system',
      content: `你是 SEO 专家。根据文章标题和内容，生成以下字段，返回严格的 JSON：
{
  "seoTitle": "50 字以内，包含核心关键词",
  "seoKeywords": "逗号分隔，3-6 个关键词",
  "seoDesc": "150 字以内，吸引点击的描述",
  "excerpt": "80 字以内的文章摘要"
}
语言：${lang}。只返回 JSON，不要其他文字。`,
    },
    {
      role: 'user',
      content: `标题：${title}\n\n内容（节选）：${truncate(stripHtml(content), 2000)}`,
    },
  ]
}

function buildTranslatePrompt(seoResult: SeoResult): ChatMessage[] {
  return [
    {
      role: 'system',
      content: `你是专业翻译。将以下 SEO 内容翻译为英文，返回严格的 JSON：
{
  "seoTitleEn": "英文 SEO 标题",
  "seoKeywordsEn": "英文关键词，逗号分隔",
  "seoDescEn": "英文 SEO 描述"
}
只返回 JSON，不要其他文字。`,
    },
    {
      role: 'user',
      content: JSON.stringify({
        seoTitle: seoResult.seoTitle,
        seoKeywords: seoResult.seoKeywords,
        seoDesc: seoResult.seoDesc,
      }),
    },
  ]
}

// ─── 插件主体 ────────────────────────────────────────────

export default {
  manifest: {
    name: 'ai-content',
    version: '1.0.0',
    description: 'AI 自动生成 SEO 字段、摘要和 slug',
    engines: { dotcms: '>=4.0.0' },
  },

  async install(ctx: PluginContext) {
    const cfg: AiConfig = {
      provider: (ctx.config.provider as AiConfig['provider']) || 'openai',
      model: (ctx.config.model as string) || 'gpt-4o-mini',
      autoSeo: ctx.config.autoSeo !== false,
      autoExcerpt: ctx.config.autoExcerpt !== false,
      autoTranslate: ctx.config.autoTranslate === true,
      language: (ctx.config.language as string) || 'zh-CN',
    }

    if (!process.env.AI_API_KEY) {
      ctx.logger.warn('[AI-Content] AI_API_KEY 未配置，插件将不执行')
      return
    }

    const handler = async (data: any) => {
      // 仅处理已发布文章
      if (data.status !== 1) return data

      const needsSeo = cfg.autoSeo && (!data.seoTitle || !data.seoKeywords || !data.seoDesc)
      const needsExcerpt = cfg.autoExcerpt && !data.excerpt
      const needsSlug = !data.slug && data.title

      // 无需要生成的字段则跳过
      if (!needsSeo && !needsExcerpt && !needsSlug) return data

      try {
        // 1. 生成 SEO + 摘要
        if (needsSeo || needsExcerpt) {
          const prompt = buildSeoPrompt(data.title, data.content, cfg.language)
          const raw = await callAi(prompt, cfg, ctx)
          const parsed = parseJsonSafe<SeoResult>(raw)

          if (parsed) {
            if (needsSeo && !data.seoTitle) data.seoTitle = parsed.seoTitle || ''
            if (needsSeo && !data.seoKeywords) data.seoKeywords = parsed.seoKeywords || ''
            if (needsSeo && !data.seoDesc) data.seoDesc = parsed.seoDesc || ''
            if (needsExcerpt && !data.excerpt) data.excerpt = parsed.excerpt || ''
            ctx.logger.info(`[AI-Content] 已生成 SEO: "${data.seoTitle?.slice(0, 30)}..."`)
          }
        }

        // 2. 翻译 SEO → 英文
        if (cfg.autoTranslate && data.seoTitle) {
          const translatePrompt = buildTranslatePrompt(data)
          const raw = await callAi(translatePrompt, cfg, ctx)
          const translated = parseJsonSafe<Record<string, string>>(raw)

          if (translated) {
            data.seoTitleEn = translated.seoTitleEn || ''
            data.seoKeywordsEn = translated.seoKeywordsEn || ''
            data.seoDescEn = translated.seoDescEn || ''
            ctx.logger.info('[AI-Content] 已翻译 SEO 为英文')
          }
        }

        // 3. 生成 slug
        if (needsSlug) {
          data.slug = generateSlug(data.title)
          ctx.logger.info(`[AI-Content] 已生成 slug: ${data.slug}`)
        }
      } catch (err: any) {
        ctx.logger.error(`[AI-Content] AI 调用失败: ${err.message}`)
        // 失败不阻塞文章保存
      }

      return data
    }

    ctx.hook('article.create', 'ai-content', handler, 40)
    ctx.hook('article.update', 'ai-content', handler, 40)

    ctx.logger.info('[AI-Content] 已加载 — provider=' + cfg.provider + ' model=' + cfg.model)
  },

  async health() {
    const hasKey = !!process.env.AI_API_KEY
    return {
      healthy: hasKey,
      message: hasKey ? 'AI_API_KEY 已配置' : 'AI_API_KEY 未配置',
      details: {
        baseUrl: process.env.AI_BASE_URL || '(default openai)',
        model: process.env.AI_MODEL || '(plugin config)',
      },
    }
  },
} satisfies DotPlugin

// ─── 辅助 ────────────────────────────────────────────────

function parseJsonSafe<T>(text: string): T | null {
  try {
    // 尝试从 markdown 代码块中提取
    const match = text.match(/```(?:json)?\s*([\s\S]*?)```/)
    const jsonStr = match ? match[1].trim() : text.trim()
    return JSON.parse(jsonStr) as T
  } catch {
    return null
  }
}
