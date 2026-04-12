/**
 * 安全 HTML 渲染 composable
 *
 * 使用 DOMPurify 对用户生成的 HTML 内容进行二次过滤，
 * 防止后端 sanitize 被绕过时的 XSS 攻击。
 *
 * 用法：
 *   const { safeHtml } = useSafeHtml()
 *   <div v-html="safeHtml(userContent)" />
 */

import DOMPurify from 'dompurify'

/** 允许的 HTML 标签白名单 */
const ALLOWED_TAGS = [
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'p', 'br', 'hr', 'pre', 'code', 'blockquote',
  'ul', 'ol', 'li',
  'a', 'img', 'figure', 'figcaption',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'strong', 'em', 'b', 'i', 'u', 's', 'sub', 'sup',
  'div', 'span', 'section', 'article',
  'video', 'audio', 'source',
  'details', 'summary',
]

/** 允许的属性白名单 */
const ALLOWED_ATTR = [
  'href', 'target', 'rel',
  'src', 'alt', 'width', 'height',
  'class', 'id',
  'controls', 'autoplay', 'loop', 'muted', 'poster',
  'colspan', 'rowspan',
  'open',
]

/** DOMPurify 配置 */
const PURIFY_CONFIG = {
  ALLOWED_TAGS,
  ALLOWED_ATTR,
  /** 强制链接在新窗口打开并添加安全属性 */
  ADD_ATTR: ['target'],
  /** 自动为外部链接添加 rel="noopener noreferrer" */
  ADD_TAGS: [],
}

export function useSafeHtml() {
  /**
   * 安全渲染 HTML 内容
   * @param html - 原始 HTML 字符串
   * @returns 经过 DOMPurify 清洗的安全 HTML
   */
  function safeHtml(html: string | null | undefined): string {
    if (!html) return ''
    return DOMPurify.sanitize(html, PURIFY_CONFIG)
  }

  /**
   * 安全渲染 HTML（自动为外部链接添加 target="_blank"）
   */
  function safeHtmlWithLinks(html: string | null | undefined): string {
    if (!html) return ''
    const clean = DOMPurify.sanitize(html, {
      ...PURIFY_CONFIG,
      AFTER_SANITIZE_ELEMENT: (node) => {
        if (node.tagName === 'A' && node.hasAttribute('href')) {
          const href = node.getAttribute('href') || ''
          if (href.startsWith('http') && !href.includes(location.hostname)) {
            node.setAttribute('target', '_blank')
            node.setAttribute('rel', 'noopener noreferrer')
          }
        }
      },
    })
    return clean
  }

  return { safeHtml, safeHtmlWithLinks }
}
