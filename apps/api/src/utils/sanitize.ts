/**
 * HTML 内容清洗工具
 *
 * 对富文本内容进行白名单过滤，防御存储型 XSS 攻击。
 * 允许安全的 HTML 标签和属性，移除危险元素。
 */

/** 允许的 HTML 标签 */
const ALLOWED_TAGS = new Set([
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'p', 'br', 'hr', 'div', 'span',
  'ul', 'ol', 'li',
  'a', 'img', 'figure', 'figcaption',
  'strong', 'b', 'em', 'i', 'u', 's', 'mark', 'small', 'sub', 'sup',
  'blockquote', 'pre', 'code',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'dl', 'dt', 'dd',
  'video', 'audio', 'source',
])

/** 允许的属性（按标签分组） */
const ALLOWED_ATTRS: Record<string, Set<string>> = {
  '*': new Set(['class', 'id', 'title', 'lang', 'dir']),
  a: new Set(['href', 'target', 'rel']),
  img: new Set(['src', 'alt', 'width', 'height', 'loading']),
  video: new Set(['src', 'width', 'height', 'controls', 'poster', 'preload']),
  audio: new Set(['src', 'controls', 'preload']),
  source: new Set(['src', 'type']),
  td: new Set(['colspan', 'rowspan']),
  th: new Set(['colspan', 'rowspan']),
  ol: new Set(['start', 'type']),
}

/** 危险协议 */
const DANGEROUS_PROTOCOLS = /^(javascript|vbscript|data|mocha|livescript):/i

/**
 * 清洗单个属性值
 */
function sanitizeAttrValue(tag: string, attr: string, value: string): string | null {
  const globalAttrs = ALLOWED_ATTRS['*']
  const tagAttrs = ALLOWED_ATTRS[tag]

  // 检查属性是否被允许
  if (!globalAttrs?.has(attr) && !tagAttrs?.has(attr)) {
    return null
  }

  // URL 类型属性检查协议
  if (['href', 'src', 'poster', 'action'].includes(attr)) {
    const trimmed = value.trim()
    if (DANGEROUS_PROTOCOLS.test(trimmed)) {
      return null
    }
  }

  // 移除内联事件处理器（以 on 开头的属性已通过白名单过滤，但双重保险）
  if (attr.startsWith('on')) {
    return null
  }

  return value
}

/**
 * 清洗 HTML 内容
 *
 * 使用正则解析（适用于服务端 Node.js 环境，无需 DOM），
 * 基于白名单保留安全标签和属性。
 */
export function sanitizeHtml(html: string): string {
  if (!html) return ''

  // 1. 移除 <script>...</script> 及其内容
  let clean = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')

  // 2. 移除 <style>...</style> 及其内容（防止 CSS 注入）
  clean = clean.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')

  // 3. 移除 HTML 注释（可能隐藏恶意内容）
  clean = clean.replace(/<!--[\s\S]*?-->/g, '')

  // 4. 处理 HTML 标签
  clean = clean.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*\/?>/g, (match, tag) => {
    const lowerTag = tag.toLowerCase()

    // 移除不允许的标签（保留内容）
    if (!ALLOWED_TAGS.has(lowerTag)) {
      // 闭合标签：直接移除
      if (match.startsWith('</')) return ''
      // 自闭合标签：直接移除
      return ''
    }

    // 闭合标签：保留
    if (match.startsWith('</')) {
      return `</${lowerTag}>`
    }

    // 提取并清洗属性
    const attrRegex = /\s([a-zA-Z-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+)))?/g
    const safeAttrs: string[] = []
    let attrMatch

    while ((attrMatch = attrRegex.exec(match)) !== null) {
      const attrName = attrMatch[1].toLowerCase()
      const attrValue = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? ''

      const cleaned = sanitizeAttrValue(lowerTag, attrName, attrValue)
      if (cleaned !== null) {
        safeAttrs.push(`${attrName}="${cleaned.replace(/"/g, '&quot;')}"`)
      }
    }

    // 自闭合标签处理
    if (match.endsWith('/>')) {
      return safeAttrs.length
        ? `<${lowerTag} ${safeAttrs.join(' ')} />`
        : `<${lowerTag} />`
    }

    return safeAttrs.length
      ? `<${lowerTag} ${safeAttrs.join(' ')}>`
      : `<${lowerTag}>`
  })

  // 5. 移除 HTML 实体编码的危险内容（如 &#x6A;&#x61;...）
  clean = clean.replace(/&#[xX]?0*(?:6A|61|76|61|53|63|72|69|70|74)\b/gi, '')

  return clean
}

/**
 * 清洗纯文本字段（标题、摘要等不允许 HTML 的字段）
 * 移除所有 HTML 标签，仅保留文本内容
 */
export function sanitizeText(text: string): string {
  if (!text) return ''
  return text
    .replace(/<[^>]*>/g, '')   // 移除所有标签
    .replace(/&nbsp;/g, ' ')   // 实体解码
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()
}
