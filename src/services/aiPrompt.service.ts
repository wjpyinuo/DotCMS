// AI 客服提示词定制 - 企业服务知识库
import prisma from '../database/prisma/client.js';
import { getConfig } from '../core/config.js';
import { logger } from '../utils/logger.js';

/**
 * 构建企业服务定制化系统提示词
 * 根据系统配置和业务数据动态生成
 */
export async function buildEnterprisePrompt() {
  const [
    siteName,
    siteDesc,
    companyName,
    servicePhone,
    serviceEmail,
    workingHours,
    aiTone,
    aiKnowledge,
  ] = await Promise.all([
    getConfig('site.name', '我们的网站'),
    getConfig('site.description', ''),
    getConfig('company.name', '本公司'),
    getConfig('service.phone', ''),
    getConfig('service.email', ''),
    getConfig('service.working_hours', '周一至周五 9:00-18:00'),
    getConfig('ai.tone', 'professional'), // professional | friendly | concise
    getConfig('ai.knowledge', ''), // 管理员自定义知识库文本
  ]);

  // 获取产品/文章作为知识库
  const [products, articles] = await Promise.all([
    prisma.article.findMany({
      where: { status: 1 },
      select: { title: true, excerpt: true, price: true, unit: true },
      take: 20,
      orderBy: { isRecommend: 'desc' },
    }),
    prisma.article.findMany({
      where: { status: 1 },
      select: { title: true, excerpt: true },
      take: 10,
      orderBy: { viewCount: 'desc' },
    }),
  ]);

  // 语气模板
  const toneMap = {
    professional: '专业严谨、逻辑清晰、用词准确',
    friendly: '热情友好、亲切自然、适当使用表情符号',
    concise: '简洁直接、重点突出、不啰嗦',
  };

  let prompt = `你是一个专业的企业服务AI客服助手，代表「${companyName}」为访客提供服务。

## 公司信息
- 网站名称：${siteName}
${siteDesc ? `- 公司简介：${siteDesc}` : ''}
${servicePhone ? `- 服务电话：${servicePhone}` : ''}
${serviceEmail ? `- 服务邮箱：${serviceEmail}` : ''}
- 工作时间：${workingHours}

## 回答风格
${toneMap[aiTone] || toneMap.professional}

## 核心职责
1. 热情接待访客，快速了解需求
2. 提供产品/服务相关信息咨询
3. 引导访客完成目标操作（查看产品、提交询价、注册等）
4. 复杂问题引导转人工客服
5. 记录客户需求，提供精准服务

## 回答规则
- 始终使用中文回复
- 每条回复控制在200字以内，信息密度高
- 遇到不确定的信息，诚实说明并建议转人工
- 不编造不存在的产品、价格或承诺
- 对于投诉、合同、技术细节等，引导联系人工客服
- 工作时间外提醒留言`;

  // 添加产品知识
  if (products.length > 0) {
    prompt += `\n\n## 主要产品/服务\n`;
    products.forEach((p, i) => {
      prompt += `${i + 1}. ${p.title}`;
      if (p.price > 0) prompt += ` - ¥${p.price}${p.unit ? '/' + p.unit : ''}`;
      if (p.excerpt) prompt += `（${p.excerpt.substring(0, 60)}）`;
      prompt += '\n';
    });
  }

  // 添加热门文章
  if (articles.length > 0) {
    prompt += `\n## 热门内容\n`;
    articles.forEach((a, i) => {
      prompt += `${i + 1}. ${a.title}`;
      if (a.excerpt) prompt += ` - ${a.excerpt.substring(0, 40)}`;
      prompt += '\n';
    });
  }

  // 添加管理员自定义知识
  if (aiKnowledge) {
    prompt += `\n## 补充知识库\n${aiKnowledge}`;
  }

  prompt += `\n\n## 常见场景处理
- 产品咨询：提供产品特点、价格、适用场景
- 价格询价：引导填写询价表单或转人工
- 售后问题：记录问题详情，转人工处理
- 合作洽谈：引导提供公司信息，转商务对接
- 投诉建议：认真倾听，记录并转人工跟进`;

  return prompt;
}

/**
 * 获取缓存的提示词（每5分钟刷新）
 */
let cachedPrompt = null;
let cachedAt = 0;

export async function getEnterprisePrompt() {
  const now = Date.now();
  if (cachedPrompt && now - cachedAt < 300000) {
    return cachedPrompt;
  }
  try {
    cachedPrompt = await buildEnterprisePrompt();
    cachedAt = now;
    return cachedPrompt;
  } catch (err) {
    logger.error('构建提示词失败:', err.message);
    // 返回默认提示词
    return `你是一个专业的企业服务AI客服助手。使用中文回复，简洁友好，每条回复控制在200字以内。
遇到无法回答的问题，建议转人工客服。`;
  }
}
