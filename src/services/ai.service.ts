// AI 客服服务 - 集成小米 MiMo / 通义千问 / DeepSeek
import { logger } from '../utils/logger.js';
import { getEnterprisePrompt } from './aiPrompt.service.js';

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

type ProviderFn = (messages: ChatMessage[]) => Promise<string>;

// ========== MiMo API ==========
async function callMiMo(messages: ChatMessage[]): Promise<string> {
  const apiKey = process.env.MIMO_API_KEY;
  if (!apiKey) throw new Error('MIMO_API_KEY 未配置');

  const response = await fetch('https://api.xiaoai.mi.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: 'MiMo-v2-pro', messages, max_tokens: 500, temperature: 0.7 }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`MiMo API 错误: ${response.status} - ${err}`);
  }

  const data = (await response.json()) as { choices: { message: { content: string } }[] };
  return data.choices[0].message.content;
}

// ========== 通义千问 API ==========
async function callTongyi(messages: ChatMessage[]): Promise<string> {
  const apiKey = process.env.TONGYI_API_KEY;
  if (!apiKey) throw new Error('TONGYI_API_KEY 未配置');

  const response = await fetch('https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: 'qwen-turbo', input: { messages }, parameters: { max_tokens: 500, temperature: 0.7 } }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`通义千问 API 错误: ${response.status} - ${err}`);
  }

  const data = (await response.json()) as { output: { text: string } };
  return data.output.text;
}

// ========== DeepSeek API ==========
async function callDeepSeek(messages: ChatMessage[]): Promise<string> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error('DEEPSEEK_API_KEY 未配置');

  const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: 'deepseek-chat', messages, max_tokens: 500, temperature: 0.7 }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`DeepSeek API 错误: ${response.status} - ${err}`);
  }

  const data = (await response.json()) as { choices: { message: { content: string } }[] };
  return data.choices[0].message.content;
}

// ========== 统一调用入口 ==========
const PROVIDERS: Record<string, ProviderFn> = {
  mimo: callMiMo,
  tongyi: callTongyi,
  deepseek: callDeepSeek,
};

/**
 * 调用 AI 生成回复
 */
export async function generateReply(chatMessages: ChatMessage[], provider: string = 'mimo'): Promise<string> {
  const systemPrompt = await getEnterprisePrompt();

  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...chatMessages,
  ];

  const fn = PROVIDERS[provider];
  if (!fn) {
    return fallbackGenerate(messages);
  }

  try {
    return await fn(messages);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error(`AI provider ${provider} 失败: ${msg}`);
    return fallbackGenerate(messages);
  }
}

/**
 * Fallback：按优先级尝试其他 provider
 */
async function fallbackGenerate(messages: ChatMessage[]): Promise<string> {
  for (const p of ['mimo', 'tongyi', 'deepseek']) {
    try {
      if (process.env[`${p.toUpperCase()}_API_KEY`]) {
        logger.info(`AI fallback to ${p}`);
        return await PROVIDERS[p](messages);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.warn(`AI fallback ${p} 失败: ${msg}`);
    }
  }
  return '抱歉，AI 客服暂时不可用。如需帮助，请拨打客服电话或留言，我们会尽快联系您。';
}

/**
 * 获取可用的 AI 服务商列表
 */
export function getAvailableProviders() {
  const providers: { key: string; name: string; priority: number }[] = [];
  if (process.env.MIMO_API_KEY) providers.push({ key: 'mimo', name: '小米 MiMo', priority: 1 });
  if (process.env.TONGYI_API_KEY) providers.push({ key: 'tongyi', name: '通义千问', priority: 2 });
  if (process.env.DEEPSEEK_API_KEY) providers.push({ key: 'deepseek', name: 'DeepSeek', priority: 3 });
  return providers.sort((a, b) => a.priority - b.priority);
}
