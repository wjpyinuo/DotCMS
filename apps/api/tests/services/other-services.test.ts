/**
 * i18n + Metrics + OpenAPI + Search services 测试
 */
import { describe, it, expect } from 'vitest'

describe('i18n messages', () => {
  it('t 函数返回中文翻译', async () => {
    const { t } = await import('../../src/i18n/messages')
    expect(t('BAD_REQUEST', 'zh-CN')).toBe('请求参数错误')
    expect(t('UNAUTHORIZED', 'zh-CN')).toBe('未登录或 Token 已过期')
    expect(t('NOT_FOUND', 'zh-CN')).toBe('资源不存在')
  })

  it('t 函数返回英文翻译', async () => {
    const { t } = await import('../../src/i18n/messages')
    expect(t('BAD_REQUEST', 'en-US')).toBe('Bad request')
    expect(t('NOT_FOUND', 'en-US')).toBe('Not found')
  })

  it('未知 key 返回 key 本身', async () => {
    const { t } = await import('../../src/i18n/messages')
    expect(t('NONEXISTENT_KEY', 'zh-CN')).toBe('NONEXISTENT_KEY')
  })
})

describe('GraphQL Loaders', () => {
  it('createLoaders 返回所有 DataLoader 实例', async () => {
    const { createLoaders } = await import('../../src/graphql/loaders')
    const loaders = createLoaders()
    expect(loaders).toHaveProperty('category')
    expect(loaders).toHaveProperty('author')
    expect(loaders).toHaveProperty('articleCategory')
    expect(loaders).toHaveProperty('articleAuthor')
    expect(loaders).toHaveProperty('articleTags')
    expect(loaders).toHaveProperty('articleSkus')
    expect(loaders).toHaveProperty('categoryChildren')
    expect(loaders).toHaveProperty('categoryArticleCount')
    expect(loaders).toHaveProperty('productCategory')
    expect(loaders).toHaveProperty('productSkus')
  })

  it('每个 loader 是 DataLoader 实例', async () => {
    const { createLoaders } = await import('../../src/graphql/loaders')
    const loaders = createLoaders()
    for (const loader of Object.values(loaders)) {
      expect(loader).toHaveProperty('load')
      expect(loader).toHaveProperty('loadMany')
      expect(typeof loader.load).toBe('function')
      expect(typeof loader.loadMany).toBe('function')
    }
  })
})

describe('Sanitize HTML 额外用例', () => {
  it('保留 blockquote 和 pre 标签', async () => {
    const { sanitizeHtml } = await import('../../src/utils/sanitize')
    const html = '<blockquote>quote</blockquote><pre>code</pre>'
    expect(sanitizeHtml(html)).toContain('<blockquote>')
    expect(sanitizeHtml(html)).toContain('<pre>')
  })

  it('保留 video/audio/source 标签', async () => {
    const { sanitizeHtml } = await import('../../src/utils/sanitize')
    const html = '<video src="/video.mp4" controls width="640"><source src="/video.mp4" type="video/mp4"></video>'
    const result = sanitizeHtml(html)
    expect(result).toContain('<video')
    expect(result).toContain('<source')
  })

  it('保留有序列表的 start 属性', async () => {
    const { sanitizeHtml } = await import('../../src/utils/sanitize')
    const html = '<ol start="5"><li>Item</li></ol>'
    const result = sanitizeHtml(html)
    expect(result).toContain('start="5"')
  })

  it('移除不允许的属性', async () => {
    const { sanitizeHtml } = await import('../../src/utils/sanitize')
    const html = '<p custom-attr="value" class="ok">text</p>'
    const result = sanitizeHtml(html)
    expect(result).toContain('class="ok"')
    expect(result).not.toContain('custom-attr')
  })
})
