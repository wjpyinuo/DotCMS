/**
 * XSS 检测中间件 — 单元测试
 */
import { describe, it, expect } from 'vitest'
import { detectXSS } from '../src/middleware/sanitize'

describe('XSS 检测', () => {
  it('应检测到 <script> 标签', () => {
    expect(detectXSS('<script>alert(1)</script>').detected).toBe(true)
    expect(detectXSS('<SCRIPT>alert(1)</SCRIPT>').detected).toBe(true)
    expect(detectXSS('hello <script src="evil.js">').detected).toBe(true)
  })

  it('应检测到 javascript: 协议', () => {
    expect(detectXSS('javascript:alert(1)').detected).toBe(true)
    expect(detectXSS('JAVASCRIPT:alert(1)').detected).toBe(true)
  })

  it('应检测到事件处理器', () => {
    expect(detectXSS('onclick=alert(1)').detected).toBe(true)
    expect(detectXSS('onerror=alert(1)').detected).toBe(true)
    expect(detectXSS('onmouseover=alert(1)').detected).toBe(true)
  })

  it('应检测到 iframe/object/embed', () => {
    expect(detectXSS('<iframe src="evil.com">').detected).toBe(true)
    expect(detectXSS('<object data="evil.swf">').detected).toBe(true)
    expect(detectXSS('<embed src="evil.swf">').detected).toBe(true)
  })

  it('应检测到 data:text/html', () => {
    expect(detectXSS('data:text/html,<h1>test</h1>').detected).toBe(true)
  })

  it('应检测到 HTML entity 编码绕过', () => {
    expect(detectXSS('&#x3C;script&#x3E;').detected).toBe(true)
    expect(detectXSS('&#60;script&#62;').detected).toBe(true)
    expect(detectXSS('%3Cscript%3E').detected).toBe(true)
  })

  it('应检测到 SVG/CSS 注入', () => {
    expect(detectXSS('<svg onload=alert(1)>').detected).toBe(true)
    expect(detectXSS('expression(alert(1))').detected).toBe(true)
  })

  it('正常文本应通过检测', () => {
    expect(detectXSS('Hello World').detected).toBe(false)
    expect(detectXSS('这是一段正常的中文内容').detected).toBe(false)
    expect(detectXSS('price: $100.00').detected).toBe(false)
    expect(detectXSS('https://example.com/path').detected).toBe(false)
    expect(detectXSS('12345').detected).toBe(false)
    expect(detectXSS('').detected).toBe(false)
  })

  it('包含 script 子串但非攻击的内容应通过', () => {
    expect(detectXSS('This is a description').detected).toBe(false)
    expect(detectXSS('subscription plan').detected).toBe(false)
  })

  it('severity 应正确分级', () => {
    expect(detectXSS('<script>alert(1)</script>').severity).toBe('critical')
    expect(detectXSS('<a href=x>').severity).toBe('warn')
    expect(detectXSS('hello world').severity).toBe(null)
  })
})
