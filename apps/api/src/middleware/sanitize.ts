/**
 * XSS 输入检测中间件 v2
 *
 * 改进：
 *   - 检测前先解码 HTML entities、URL 编码、Unicode 转义
 *   - 覆盖 SVG/CSS/模板注入等现代 XSS 向量
 *   - 检测 null bytes、控制字符
 *   - 白名单属性值校验（href/src 协议检查）
 *
 * 注意：Hono 中 request body 只能读取一次，不能在中间件中预先读取再放回。
 * body 的安全校验交给 Zod schema + utils/sanitize.ts 白名单清理。
 */
import type { Context, Next } from 'hono'
import { AppError } from '../utils/errors'

/** 检测模式（按严重度分级） */
interface DetectionPattern {
  regex: RegExp
  /** 严重度：critical 立即拦截，warn 仅记录 */
  severity: 'critical' | 'warn'
  /** 检测描述（用于日志） */
  desc: string
}

const XSS_PATTERNS: DetectionPattern[] = [
  // —— Critical：直接可执行的 XSS ——
  { regex: /<script[\s/>]/i, severity: 'critical', desc: 'script tag open' },
  { regex: /<\/script>/i, severity: 'critical', desc: 'script tag close' },
  { regex: /javascript\s*:/i, severity: 'critical', desc: 'javascript protocol' },
  { regex: /vbscript\s*:/i, severity: 'critical', desc: 'vbscript protocol' },
  { regex: /data\s*:\s*text\/html/i, severity: 'critical', desc: 'data URI html' },
  { regex: /expression\s*\(/i, severity: 'critical', desc: 'CSS expression' },
  { regex: /url\s*\(\s*['"]?\s*javascript:/i, severity: 'critical', desc: 'CSS url js' },

  // —— Critical：事件处理器 ——
  {
    regex:
      /\bon(?:load|error|click|mouse\w+|focus|blur|key\w+|touch\w+|pointer\w+|abort|afterprint|beforeprint|beforeunload|blur|canplay|canplaythrough|change|contextmenu|copy|cut|dblclick|drag|dragend|dragenter|dragleave|dragover|dragstart|drop|durationchange|emptied|ended|formdata|hashchange|input|invalid|languagechange|loadeddata|loadedmetadata|message|offline|online|pagehide|pageshow|paste|pause|play|playing|popstate|progress|ratechange|reset|resize|scroll|search|seeked|seeking|select|slotchange|stalled|storage|submit|suspend|timeupdate|toggle|unload|volumechange|waiting|wheel)\s*=/i,
    severity: 'critical',
    desc: 'event handler attribute',
  },

  // —— Critical：危险标签 ——
  { regex: /<iframe/i, severity: 'critical', desc: 'iframe tag' },
  { regex: /<object/i, severity: 'critical', desc: 'object tag' },
  { regex: /<embed/i, severity: 'critical', desc: 'embed tag' },
  { regex: /<svg[\s/>]/i, severity: 'critical', desc: 'svg tag (onload vector)' },
  { regex: /<math/i, severity: 'critical', desc: 'math tag' },
  { regex: /<form[\s/>]/i, severity: 'critical', desc: 'form tag (action hijack)' },

  // —— Critical：META/Link 注入 ——
  { regex: /<meta[\s/>]/i, severity: 'critical', desc: 'meta tag injection' },
  { regex: /<link[\s/>]/i, severity: 'critical', desc: 'link tag injection' },
  { regex: /<base[\s/>]/i, severity: 'critical', desc: 'base tag injection' },

  // —— Critical：编码绕过 ——
  {
    regex: /&#x?(?:0*6[aA]|0*61|0*76|0*53|0*63|0*72|0*69|0*70|0*74)\b/i,
    severity: 'critical',
    desc: 'HTML entity encoded dangerous chars',
  },
  { regex: /\\u00[0-3]\d/i, severity: 'critical', desc: 'unicode control chars' },
  { regex: /\x00/, severity: 'critical', desc: 'null byte' },

  // —— Warn：可疑但不确定 ——
  { regex: /<a[\s/>]/i, severity: 'warn', desc: 'anchor tag in query (potential)' },
  { regex: /<style/i, severity: 'warn', desc: 'style tag (potential CSS injection)' },
  { regex: /<!--/, severity: 'warn', desc: 'HTML comment (potential)' },
]

/**
 * 解码多层编码，返回解码后的字符串
 *
 * XSS 攻击常用多层编码绕过检测，这里逐层解码：
 * 1. URL 编码 (%3Cscript%3E)
 * 2. HTML entities (&#x3C;script&#x3E;)
 * 3. Unicode escapes (\u003cscript\u003e)
 */
function deepDecode(input: string): string {
  let decoded = input
  let prev = ''

  // 最多解码 3 层（防止无限循环）
  for (let i = 0; i < 3 && decoded !== prev; i++) {
    prev = decoded

    // URL 解码
    try {
      const urlDecoded = decodeURIComponent(decoded)
      if (urlDecoded !== decoded) decoded = urlDecoded
    } catch {
      /* 解码失败，保留原值 */
    }

    // HTML entity 解码（数字和十六进制）
    decoded = decoded
      .replace(/&#x([0-9a-fA-F]+);?/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/&#(\d+);?/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&amp;/gi, '&') // 最后解码 &，因为其他实体包含 &

    // Unicode 转义
    decoded = decoded.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  }

  return decoded
}

/**
 * 检测字符串是否包含 XSS 攻击特征
 *
 * 先深度解码，再逐模式匹配。
 * 返回 { detected: boolean, severity, pattern? }
 */
export function detectXSS(input: string): { detected: boolean; severity: 'critical' | 'warn' | null; desc?: string } {
  if (!input || typeof input !== 'string') return { detected: false, severity: null }

  const decoded = deepDecode(input)
  const normalized = decoded.toLowerCase()

  for (const { regex, severity, desc } of XSS_PATTERNS) {
    if (regex.test(normalized) || regex.test(decoded)) {
      return { detected: true, severity, desc }
    }
  }

  return { detected: false, severity: null }
}

/**
 * 递归检测对象中所有字符串值
 */
function detectXSSInObject(obj: Record<string, unknown>): string | null {
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string') {
      const result = detectXSS(value)
      if (result.detected) return key
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const hit = detectXSSInObject(value as Record<string, unknown>)
      if (hit) return `${key}.${hit}`
    }
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) {
        if (typeof value[i] === 'string') {
          const result = detectXSS(value[i])
          if (result.detected) return `${key}[${i}]`
        }
      }
    }
  }
  return null
}

/**
 * XSS 检测中间件
 * 扫描 query 参数和 header 中的可疑内容
 */
export async function sanitizeInput(c: Context, next: Next) {
  if (!c.req.path.startsWith('/api/')) {
    return next()
  }

  // 检测 query 参数
  const queryEntries = c.req.query()
  for (const [key, value] of Object.entries(queryEntries)) {
    if (value) {
      const result = detectXSS(value)
      if (result.severity === 'critical') {
        throw AppError.badRequest(`请求参数 "${key}" 包含不安全内容`)
      }
      if (result.severity === 'warn') {
        // warn 级别不拦截，但记录到日志（便于审计）
        import('../utils/logger').then((m) =>
          m.logger.warn(`[XSS:warn] ${c.req.method} ${c.req.path} param="${key}" pattern="${result.desc}"`),
        )
      }
    }
  }

  // 检测 header 中可能被注入的字段
  const suspiciousHeaders = ['referer', 'x-forwarded-host', 'origin']
  for (const header of suspiciousHeaders) {
    const value = c.req.header(header) || ''
    if (value) {
      const result = detectXSS(value)
      if (result.severity === 'critical') {
        throw AppError.badRequest('请求头包含不安全内容')
      }
    }
  }

  await next()
}
