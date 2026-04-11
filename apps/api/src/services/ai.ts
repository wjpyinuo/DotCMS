/**
 * AI 客服服务 — MiMo / 通义千问 / DeepSeek
 */
import { AppError } from '../../utils/errors'
import { logger } from '../utils/logger'

interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

const providers: Record<string, (messages: ChatMessage[]) => Promise<string>> = {
  mimo: async (messages) => {
    const res = await fetch('https://api.xiaoai.mi.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.MIMO_API_KEY}` },
      body: JSON.stringify({ model: 'MiMo-v2-pro', messages, max_tokens: 500, temperature: 0.7 }),
    })
    if (!res.ok) throw AppError.internal(`MiMo API 请求失败: ${res.status}`)
    const data = (await res.json()) as Record<string, unknown>
    if (!data.choices?.[0]?.message?.content) throw AppError.internal('MiMo API 响应格式异常')
    return data.choices[0].message.content
  },
  tongyi: async (messages) => {
    const res = await fetch('https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.TONGYI_API_KEY}` },
      body: JSON.stringify({ model: 'qwen-turbo', input: { messages }, parameters: { max_tokens: 500 } }),
    })
    if (!res.ok) throw AppError.internal(`通义 API 请求失败: ${res.status}`)
    const data = (await res.json()) as Record<string, unknown>
    if (!data.output?.text) throw AppError.internal('通义 API 响应格式异常')
    return data.output.text
  },
  deepseek: async (messages) => {
    const res = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}` },
      body: JSON.stringify({ model: 'deepseek-chat', messages, max_tokens: 500, temperature: 0.7 }),
    })
    if (!res.ok) throw AppError.internal(`DeepSeek API 请求失败: ${res.status}`)
    const data = (await res.json()) as Record<string, unknown>
    if (!data.choices?.[0]?.message?.content) throw AppError.internal('DeepSeek API 响应格式异常')
    return data.choices[0].message.content
  },
}

export async function generateReply(chatMessages: ChatMessage[], provider = 'mimo'): Promise<string> {
  const systemPrompt = await getEnterprisePrompt()
  const messages: ChatMessage[] = [{ role: 'system', content: systemPrompt }, ...chatMessages]

  const fn = providers[provider]
  if (!fn) return fallback(messages)

  try {
    return await fn(messages)
  } catch (err) {
    logger.error(`AI provider "${provider}" failed:`, err)
    return fallback(messages)
  }
}

async function fallback(messages: ChatMessage[]): Promise<string> {
  for (const p of ['mimo', 'tongyi', 'deepseek']) {
    try {
      if (process.env[`${p.toUpperCase()}_API_KEY`] && providers[p]) return await providers[p](messages)
    } catch {
      continue
    }
  }
  return '抱歉，AI 客服暂时不可用。请留下联系方式，我们会尽快联系您。'
}

async function getEnterprisePrompt(): Promise<string> {
  return '你是一名专业的企业客服助手，请礼貌、专业地回答用户问题。如果不确定，请建议用户联系人工客服。'
}

/**
 * 获取可用的 AI provider 列表
 * 注意：不暴露具体的环境变量名，仅返回 provider 名称
 */
export function getAvailableProviders(): string[] {
  const providerEnvMap: Record<string, string> = {
    mimo: 'MIMO_API_KEY',
    tongyi: 'TONGYI_API_KEY',
    deepseek: 'DEEPSEEK_API_KEY',
  }
  return Object.entries(providerEnvMap)
    .filter(([_, envKey]) => !!process.env[envKey])
    .map(([name]) => name)
}
