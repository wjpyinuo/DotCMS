/**
 * XSS 安全测试 — sanitizeHtml 防护验证
 *
 * 覆盖：所有 v-html 渲染入口的净化安全性
 * 确保 sanitizeHtml 在写入时执行，拦截所有已知攻击向量
 */
import { describe, it, expect } from 'vitest'
import { sanitizeHtml, sanitizeText } from '../../src/utils/sanitize'

describe('sanitizeHtml XSS 防护', () => {
  it('应拦截 <script> 注入', () => {
    const input = '<script>alert("xss")</script><p>safe</p>'
    const result = sanitizeHtml(input)
    expect(result).not.toContain('<script')
    expect(result).not.toContain('alert')
    expect(result).toContain('<p>safe</p>')
  })

  it('应拦截 <img onerror> 注入', () => {
    const input = '<img src=x onerror=alert(1)>'
    const result = sanitizeHtml(input)
    expect(result).not.toContain('onerror')
    expect(result).not.toContain('alert')
  })

  it('应拦截 <iframe> 注入', () => {
    const input = '<iframe src="javascript:alert(1)"></iframe>'
    const result = sanitizeHtml(input)
    expect(result).not.toContain('<iframe')
    expect(result).not.toContain('javascript:')
  })

  it('应拦截 <svg onload> 注入', () => {
    const input = '<svg onload=alert(1)><circle r=50/></svg>'
    const result = sanitizeHtml(input)
    expect(result).not.toContain('onload')
    expect(result).not.toContain('alert')
  })

  it('应拦截 <a href="javascript:"> 注入', () => {
    const input = '<a href="javascript:alert(1)">click</a>'
    const result = sanitizeHtml(input)
    expect(result).not.toContain('javascript:')
    expect(result).not.toContain('alert')
  })

  it('应拦截 <body onload> 注入', () => {
    const input = '<body onload=alert(1)>'
    const result = sanitizeHtml(input)
    expect(result).not.toContain('onload')
    expect(result).not.toContain('alert')
  })

  it('应拦截 <input onfocus> 注入', () => {
    const input = '<input onfocus=alert(1) autofocus>'
    const result = sanitizeHtml(input)
    expect(result).not.toContain('onfocus')
    expect(result).not.toContain('autofocus')
    expect(result).not.toContain('alert')
  })

  it('应拦截 <details ontoggle> 注入', () => {
    const input = '<details open ontoggle=alert(1)>'
    const result = sanitizeHtml(input)
    expect(result).not.toContain('ontoggle')
    expect(result).not.toContain('alert')
  })

  it('应保留安全标签 (p, h1-h6, a, img, ul, ol, li, blockquote, code, pre)', () => {
    const input = '<h1>Title</h1><p>Text with <a href="https://example.com">link</a></p><ul><li>item</li></ul><code>code</code>'
    const result = sanitizeHtml(input)
    expect(result).toContain('<h1>')
    expect(result).toContain('<p>')
    expect(result).toContain('<a')
    expect(result).toContain('href="https://example.com"')
    expect(result).toContain('<ul>')
    expect(result).toContain('<li>')
    expect(result).toContain('<code>')
  })

  it('应保留安全的 img src', () => {
    const input = '<img src="https://example.com/image.jpg" alt="photo">'
    const result = sanitizeHtml(input)
    expect(result).toContain('src="https://example.com/image.jpg"')
    expect(result).toContain('alt="photo"')
  })

  it('应处理空字符串', () => {
    expect(sanitizeHtml('')).toBe('')
  })

  it('应处理纯文本（无 HTML）', () => {
    const input = 'Hello World 你好世界'
    expect(sanitizeHtml(input)).toBe('Hello World 你好世界')
  })
})

describe('sanitizeText 安全防护', () => {
  it('应移除所有 HTML 标签', () => {
    const input = '<b>bold</b> <script>alert(1)</script> text'
    const result = sanitizeText(input)
    expect(result).not.toContain('<')
    expect(result).not.toContain('>')
    expect(result).toContain('bold')
    expect(result).toContain('text')
  })

  it('应处理空字符串', () => {
    expect(sanitizeText('')).toBe('')
  })

  it('应处理特殊字符', () => {
    const input = '<>&"\''
    const result = sanitizeText(input)
    expect(result).not.toContain('<')
    expect(result).not.toContain('>')
  })
})
