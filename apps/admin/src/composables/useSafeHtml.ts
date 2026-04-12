/**
 * useSafeHtml — XSS 安全的 HTML 渲染
 *
 * 使用 DOMPurify 清洗用户输入的 HTML，防止 XSS 攻击。
 * 返回一个将 HTML 字符串转为安全 innerHTML 对象的函数。
 */
import DOMPurify from 'dompurify'

export function useSafeHtml() {
  function safeHtml(html: string): { __html: string } {
    return { __html: DOMPurify.sanitize(html) }
  }

  return { safeHtml }
}
