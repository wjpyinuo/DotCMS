import { describe, it, expect } from 'vitest'
import { sanitizeHtml, sanitizeText } from '../../src/utils/sanitize'

describe('sanitizeHtml', () => {
  it('允许安全标签', () => {
    const html = '<p>Hello <strong>World</strong></p>'
    expect(sanitizeHtml(html)).toBe('<p>Hello <strong>World</strong></p>')
  })

  it('移除 <script> 标签及内容', () => {
    const html = '<p>safe</p><script>alert("xss")</script>'
    const result = sanitizeHtml(html)
    expect(result).not.toContain('<script')
    expect(result).not.toContain('alert')
    expect(result).toContain('<p>safe</p>')
  })

  it('移除 <style> 标签及内容', () => {
    const html = '<style>body{display:none}</style><p>ok</p>'
    const result = sanitizeHtml(html)
    expect(result).not.toContain('<style')
    expect(result).toContain('<p>ok</p>')
  })

  it('移除 javascript: 协议', () => {
    const html = '<a href="javascript:alert(1)">click</a>'
    const result = sanitizeHtml(html)
    expect(result).not.toContain('javascript:')
  })

  it('移除 vbscript: 协议', () => {
    const html = '<a href="vbscript:msgbox(1)">click</a>'
    const result = sanitizeHtml(html)
    expect(result).not.toContain('vbscript:')
  })

  it('保留安全的 href', () => {
    const html = '<a href="https://example.com" target="_blank" rel="noopener">link</a>'
    const result = sanitizeHtml(html)
    expect(result).toContain('href="https://example.com"')
  })

  it('移除不允许的标签', () => {
    const html = '<iframe src="evil.com"></iframe><p>text</p>'
    const result = sanitizeHtml(html)
    expect(result).not.toContain('<iframe')
    expect(result).toContain('<p>text</p>')
  })

  it('移除 HTML 注释', () => {
    const html = '<!-- comment --><p>ok</p>'
    const result = sanitizeHtml(html)
    expect(result).not.toContain('<!--')
    expect(result).toContain('<p>ok</p>')
  })

  it('移除 onclick 等事件属性', () => {
    // onclick 会被白名单过滤掉（不在允许的属性中）
    const html = '<img src="x" onerror="alert(1)">'
    const result = sanitizeHtml(html)
    expect(result).not.toContain('onerror')
  })

  it('空字符串返回空', () => {
    expect(sanitizeHtml('')).toBe('')
  })

  it('纯文本保持不变', () => {
    expect(sanitizeHtml('hello world')).toBe('hello world')
  })

  it('保留 table 标签', () => {
    const html = '<table><thead><tr><th>Name</th></tr></thead><tbody><tr><td>Value</td></tr></tbody></table>'
    const result = sanitizeHtml(html)
    expect(result).toContain('<table>')
    expect(result).toContain('<th>Name</th>')
    expect(result).toContain('<td>Value</td>')
  })

  it('保留 img 的 src/alt/width/height', () => {
    const html = '<img src="/img/photo.jpg" alt="Photo" width="100" height="50">'
    const result = sanitizeHtml(html)
    expect(result).toContain('src="/img/photo.jpg"')
    expect(result).toContain('alt="Photo"')
  })
})

describe('sanitizeText', () => {
  it('移除所有 HTML 标签', () => {
    expect(sanitizeText('<p>Hello <b>World</b></p>')).toBe('Hello World')
  })

  it('解码 HTML 实体', () => {
    expect(sanitizeText('Tom &amp; Jerry')).toBe('Tom & Jerry')
    expect(sanitizeText('a&lt;b')).toBe('a<b')
  })

  it('空字符串返回空', () => {
    expect(sanitizeText('')).toBe('')
  })

  it('纯文本保持不变', () => {
    expect(sanitizeText('hello world')).toBe('hello world')
  })

  it('去除首尾空白', () => {
    expect(sanitizeText('  hello  ')).toBe('hello')
  })
})
