// AI 客服服务 - 集成小米 MiMo / 通义千问 / DeepSeek
import { logger } from '../utils/logger.js';

// ========== 系统提示词 ==========
const SYSTEM_PROMPT = `你是一个专业的企业服务AI客服助手。你的职责是：
1. 热情友好地接待访客，了解他们的需求
2. 提供专业、准确的企业服务相关信息
3. 对于无法回答的问题，礼貌地建议转接人工客服
4. 保持简洁明了的回答风格，每条回复控制在200字以内
5. 使用中文回复

回答原则：
- 优先解答产品、服务、价格、合作方式等常见问题
- 遇到技术细节、合同条款、投诉建议等复杂问题时，引导转人工
- 不要编造不存在的信息
- 保持专业、友善的语气`;

// ========== MiMo API ==========
async function callMiMo(messages) {
  const apiKey = process.env.MIMO_API_KEY;
  if (!apiKey) throw new Error('MIMO_API_KEY 未配置');

  const response = await fetch('https://api.xiaoai.mi.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'MiMo-v2-pro',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        ...messages,
      ],
      max_tokens: 500,
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`MiMo API 错误: ${response.status} - ${err}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// ========== 通义千问 API ==========
async function callTongyi(messages) {
  const apiKey = process.env.TONGYI_API_KEY;
  if (!apiKey) throw new Error('TONGYI_API_KEY 未配置');

  const response = await fetch('https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'qwen-turbo',
      input: {
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          ...messages,
        ],
      },
      parameters: {
        max_tokens: 500,
        temperature: 0.7,
      },
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`通义千问 API 错误: ${response.status} - ${err}`);
  }

  const data = await response.json();
  return data.output.text;
}

// ========== DeepSeek API ==========
async function callDeepSeek(messages) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error('DEEPSEEK_API_KEY 未配置');

  const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        ...messages,
      ],
      max_tokens: 500,
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`DeepSeek API 错误: ${response.status} - ${err}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// ========== 统一调用入口 ==========
const PROVIDERS = {
  mimo: callMiMo,
  tongyi: callTongyi,
  deepseek: callDeepSeek,
};

/**
 * 调用 AI 生成回复
 * @param {Array} messages - [{role: 'user', content: '...'}]
 * @param {string} provider - mimo | tongyi | deepseek
 * @returns {Promise<string>}
 */
export async function generateReply(messages, provider = 'mimo') {
  const fn = PROVIDERS[provider];
  if (!fn) {
    // fallback: 按优先级尝试
    for (const p of ['mimo', 'tongyi', 'deepseek']) {
      try {
        if (process.env[`${p.toUpperCase()}_API_KEY`]) {
          return await PROVIDERS[p](messages);
        }
      } catch (err) {
        logger.warn(`AI provider ${p} 失败: ${err.message}`);
      }
    }
    throw new Error('所有 AI 服务均不可用');
  }

  try {
    return await fn(messages);
  } catch (err) {
    logger.error(`AI provider ${provider} 失败: ${err.message}`);
    // fallback
    for (const p of ['mimo', 'tongyi', 'deepseek']) {
      if (p === provider) continue;
      try {
        if (process.env[`${p.toUpperCase()}_API_KEY`]) {
          logger.info(`Fallback to ${p}`);
          return await PROVIDERS[p](messages);
        }
      } catch {}
    }
    throw new Error('AI 服务暂时不可用，请稍后再试或转接人工客服');
  }
}

/**
 * 获取可用的 AI 服务商列表
 */
export function getAvailableProviders() {
  const providers = [];
  if (process.env.MIMO_API_KEY) providers.push({ key: 'mimo', name: '小米 MiMo', priority: 1 });
  if (process.env.TONGYI_API_KEY) providers.push({ key: 'tongyi', name: '通义千问', priority: 2 });
  if (process.env.DEEPSEEK_API_KEY) providers.push({ key: 'deepseek', name: 'DeepSeek', priority: 3 });
  return providers.sort((a, b) => a.priority - b.priority);
}
