/**
 * Qidot CMS — 富文本处理服务
 * 
 * 支持 Markdown ↔ HTML、XSS 净化、摘要提取、目录生成
 */

import { marked } from 'marked';
import { JSDOM } from 'jsdom';
import type { DOMWindow } from 'jsdom';

// DOMPurify 无官方类型，使用结构化接口
interface SanitizeConfig {
  ALLOWED_TAGS?: string[];
  ALLOWED_ATTR?: string[];
  ALLOW_DATA_ATTR?: boolean;
  FORBID_TAGS?: string[];
  FORBID_ATTR?: string[];
}

interface DOMPurifyInstance {
  sanitize(dirty: string, config?: SanitizeConfig): string;
  addHook(hook: string, callback: (node: Element) => void): void;
}

let DOMPurify: DOMPurifyInstance | null = null;

async function initDOMPurify(): Promise<void> {
  if (DOMPurify) return;
  const createDOMPurify = (await import('dompurify')).default;
  const window = new JSDOM('').window as unknown as DOMWindow & Window;
  DOMPurify = createDOMPurify(window) as DOMPurifyInstance;
  
  DOMPurify.addHook('afterSanitizeAttributes', (node: Element) => {
    if (node.tagName === 'A') node.setAttribute('rel', 'noopener noreferrer');
    if (node.tagName === 'IMG') node.setAttribute('loading', 'lazy');
  });
}

import { logger } from '../utils/logger.js';

const PURIFY_CONFIG = {
  ALLOWED_TAGS: [
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'p', 'br', 'hr', 'ul', 'ol', 'li',
    'blockquote', 'pre', 'code', 'a', 'img',
    'figure', 'figcaption', 'strong', 'em', 'del', 'ins', 'mark',
    'table', 'thead', 'tbody', 'tr', 'th', 'td',
    'div', 'span', 'section', 'video', 'audio', 'source',
    'details', 'summary',
  ],
  ALLOWED_ATTR: [
    'href', 'target', 'rel', 'title', 'src', 'alt',
    'width', 'height', 'class', 'id', 'controls',
    'autoplay', 'loop', 'muted', 'open', 'loading',
  ],
  ALLOW_DATA_ATTR: true,
  FORBID_TAGS: ['script', 'style', 'iframe', 'form', 'input', 'object', 'embed'],
  FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
};

/**
 * Markdown → 安全 HTML
 */
export async function markdownToHtml(markdown: string): Promise<string> {
  await initDOMPurify();
  const rawHtml = await marked.parse(markdown, { gfm: true, breaks: true });
  return DOMPurify!.sanitize(rawHtml, PURIFY_CONFIG);
}

/**
 * 安全净化 HTML
 */
export async function sanitizeHtml(html: string): Promise<string> {
  await initDOMPurify();
  return DOMPurify!.sanitize(html, PURIFY_CONFIG);
}

/**
 * 从 HTML 提取纯文本摘要
 */
export function extractExcerpt(html: string, maxLength = 200): string {
  const dom = new JSDOM(html);
  const text = dom.window.document.body.textContent ?? '';
  const cleaned = text.replace(/\s+/g, ' ').trim();
  return cleaned.length <= maxLength ? cleaned : cleaned.slice(0, maxLength).replace(/\s+\S*$/, '') + '...';
}

/**
 * 目录项
 */
export interface TocItem {
  id: string;
  text: string;
  level: number;
}

/**
 * 从 HTML 生成目录
 */
export function generateToc(html: string): TocItem[] {
  const dom = new JSDOM(html);
  const headings = dom.window.document.querySelectorAll('h1, h2, h3, h4, h5, h6');
  const toc: TocItem[] = [];

  headings.forEach((heading: Element, index: number) => {
    const level = parseInt(heading.tagName[1] ?? '1');
    const text = heading.textContent?.trim() ?? '';
    const id = heading.id || `heading-${index}-${text.toLowerCase().replace(/[^\w\u4e00-\u9fff]+/g, '-')}`;
    heading.id = id;
    toc.push({ id, text, level });
  });

  return toc;
}

/**
 * 从 HTML 提取图片 URL
 */
export function extractImages(html: string): string[] {
  const dom = new JSDOM(html);
  return Array.from(dom.window.document.querySelectorAll('img'))
    .map((img) => img.getAttribute('src'))
    .filter((src): src is string => !!src);
}

/**
 * 为代码块添加高亮标记
 */
export function highlightCodeBlocks(html: string): string {
  const dom = new JSDOM(html);
  dom.window.document.querySelectorAll('pre code').forEach((block) => {
    const pre = block.parentElement;
    if (!pre) return;
    const langClass = Array.from(block.classList).find((c) => c.startsWith('language-'));
    const lang = langClass?.replace('language-', '') ?? 'text';
    pre.setAttribute('data-language', lang);
    pre.classList.add('code-block', `lang-${lang}`);
  });
  return dom.window.document.body.innerHTML;
}

/**
 * 估算阅读时长（分钟）
 */
export function estimateReadingTime(html: string): number {
  const dom = new JSDOM(html);
  const text = dom.window.document.body.textContent ?? '';
  const words = text.replace(/\s+/g, ' ').trim().split(/\s+/).length;
  const wpm = /[\u4e00-\u9fff]/.test(text) ? 300 : 200;
  return Math.max(1, Math.ceil(words / wpm));
}

/**
 * 初始化
 */
export function initRichText(): void {
  marked.setOptions({ gfm: true, breaks: true });
  logger.info('[RichText] 富文本处理服务已初始化');
}
