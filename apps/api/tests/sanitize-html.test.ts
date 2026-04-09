/**
 * HTML 内容清洗工具 — 单元测试
 */
import { describe, it, expect } from "vitest"
import { sanitizeHtml, sanitizeText } from "../src/utils/sanitize"

describe("sanitizeHtml", () => {
  it("应保留安全标签", () => {
    const html = "<p>Hello <strong>World</strong></p>"
    expect(sanitizeHtml(html)).toContain("<p>")
    expect(sanitizeHtml(html)).toContain("<strong>")
  })

  it("应移除 script 标签及内容", () => {
    const html = '<p>Safe</p><script>alert("xss")</script><p>Text</p>'
    const result = sanitizeHtml(html)
    expect(result).not.toContain("<script")
    expect(result).not.toContain("alert")
    expect(result).toContain("<p>Safe</p>")
    expect(result).toContain("<p>Text</p>")
  })

  it("应移除 style 标签及内容", () => {
    const html = "<p>Text</p><style>body { display: none; }</style>"
    const result = sanitizeHtml(html)
    expect(result).not.toContain("<style")
    expect(result).not.toContain("display")
  })

  it("应移除 HTML 注释", () => {
    const html = "<!-- malicious comment --><p>Content</p>"
    const result = sanitizeHtml(html)
    expect(result).not.toContain("<!--")
    expect(result).toContain("<p>Content</p>")
  })

  it("应移除不允许的标签", () => {
    const html = '<form><input type="text"><button>Submit</button></form>'
    const result = sanitizeHtml(html)
    expect(result).not.toContain("<form")
    expect(result).not.toContain("<input")
    expect(result).not.toContain("<button")
  })

  it("应保留允许的属性", () => {
    const html = '<a href="https://example.com" target="_blank">Link</a>'
    const result = sanitizeHtml(html)
    expect(result).toContain('href="https://example.com"')
    expect(result).toContain('target="_blank"')
  })

  it("应移除 javascript: 协议链接", () => {
    const html = '<a href="javascript:alert(1)">Click</a>'
    const result = sanitizeHtml(html)
    expect(result).not.toContain("javascript:")
  })

  it("应移除 vbscript: 协议链接", () => {
    const html = '<a href="vbscript:msgbox(1)">Click</a>'
    const result = sanitizeHtml(html)
    expect(result).not.toContain("vbscript:")
  })

  it("应移除 data:text/html 链接", () => {
    const html = '<a href="data:text/html,<h1>XSS</h1>">Click</a>'
    const result = sanitizeHtml(html)
    expect(result).not.toContain("data:text/html")
  })

  it("应处理大小写混合的危险标签", () => {
    const html = "<ScRiPt>alert(1)</ScRiPt><p>Safe</p>"
    const result = sanitizeHtml(html)
    expect(result).not.toContain("script")
    expect(result).toContain("<p>Safe</p>")
  })

  it("应保留 img 标签的安全属性", () => {
    const html = '<img src="https://example.com/img.jpg" alt="Image" width="100" height="50">'
    const result = sanitizeHtml(html)
    expect(result).toContain('src="https://example.com/img.jpg"')
    expect(result).toContain('alt="Image"')
  })

  it("应移除 img 的 onerror 事件", () => {
    const html = '<img src="x" onerror="alert(1)">'
    const result = sanitizeHtml(html)
    expect(result).not.toContain("onerror")
    expect(result).not.toContain("alert")
  })

  it("应保留表格标签", () => {
    const html = "<table><thead><tr><th>Header</th></tr></thead><tbody><tr><td>Data</td></tr></tbody></table>"
    const result = sanitizeHtml(html)
    expect(result).toContain("<table>")
    expect(result).toContain("<th>Header</th>")
    expect(result).toContain("<td>Data</td>")
  })

  it("应保留代码块标签", () => {
    const html = "<pre><code>const x = 1;</code></pre>"
    const result = sanitizeHtml(html)
    expect(result).toContain("<pre>")
    expect(result).toContain("<code>")
  })

  it("应处理空字符串", () => {
    expect(sanitizeHtml("")).toBe("")
  })

  it("应处理 null/undefined", () => {
    expect(sanitizeHtml(null as any)).toBe("")
    expect(sanitizeHtml(undefined as any)).toBe("")
  })

  it("应处理纯文本（无 HTML）", () => {
    const text = "Just plain text"
    expect(sanitizeHtml(text)).toBe(text)
  })

  it("应保留 blockquote 标签", () => {
    const html = "<blockquote>A quote</blockquote>"
    expect(sanitizeHtml(html)).toContain("<blockquote>")
  })

  it("应保留列表标签", () => {
    const html = "<ul><li>Item 1</li><li>Item 2</li></ul>"
    const result = sanitizeHtml(html)
    expect(result).toContain("<ul>")
    expect(result).toContain("<li>")
  })

  it("应保留 video/audio/source 标签", () => {
    const html = '<video controls><source src="video.mp4" type="video/mp4"></video>'
    const result = sanitizeHtml(html)
    expect(result).toContain("<video")
    expect(result).toContain("controls")
    expect(result).toContain("<source")
  })

  it("应保留 em/i/u/s/mark 等格式化标签", () => {
    const html = "<em>italic</em> <u>underline</u> <s>strike</s> <mark>highlight</mark>"
    const result = sanitizeHtml(html)
    expect(result).toContain("<em>")
    expect(result).toContain("<u>")
    expect(result).toContain("<s>")
    expect(result).toContain("<mark>")
  })

  it("应保留 dl/dt/dd 定义列表", () => {
    const html = "<dl><dt>Term</dt><dd>Definition</dd></dl>"
    const result = sanitizeHtml(html)
    expect(result).toContain("<dt>Term</dt>")
    expect(result).toContain("<dd>Definition</dd>")
  })
})

describe("sanitizeText", () => {
  it("应移除所有 HTML 标签", () => {
    const html = "<p>Hello <strong>World</strong></p>"
    expect(sanitizeText(html)).toBe("Hello World")
  })

  it("应解码 HTML 实体", () => {
    expect(sanitizeText("&lt;tag&gt;")).toBe("<tag>")
    expect(sanitizeText("&amp;")).toBe("&")
    expect(sanitizeText("space&nbsp;here")).toBe("space here")
  })

  it("应处理空字符串", () => {
    expect(sanitizeText("")).toBe("")
  })

  it("应处理 null/undefined", () => {
    expect(sanitizeText(null as any)).toBe("")
    expect(sanitizeText(undefined as any)).toBe("")
  })

  it("应处理纯文本", () => {
    expect(sanitizeText("Hello World")).toBe("Hello World")
  })

  it("应 trim 结果", () => {
    expect(sanitizeText("  <p>  text  </p>  ")).toBe("text")
  })

  it("应移除嵌套标签", () => {
    const html = "<div><p><span><b>Deep</b></span></p></div>"
    expect(sanitizeText(html)).toBe("Deep")
  })

  it("应解码引号实体", () => {
    expect(sanitizeText("&quot;quoted&quot;")).toBe('"quoted"')
    expect(sanitizeText("&#39;apostrophe&#39;")).toBe("'apostrophe'")
  })

  it("应解码大于小于号", () => {
    expect(sanitizeText("&lt;div&gt;")).toBe("<div>")
  })

  it("应处理混合实体和标签", () => {
    const input = "<p>&lt;script&gt; is dangerous</p>"
    const result = sanitizeText(input)
    expect(result).toBe("<script> is dangerous")
  })
})
