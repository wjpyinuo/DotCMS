/**
 * Admin 组件 — 单元测试
 */
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import zhCN from '../i18n/locales/zh-CN'
import enUS from '../i18n/locales/en-US'

// 创建 i18n 实例供测试使用
function createTestI18n() {
  return createI18n({
    legacy: false,
    locale: 'zh-CN',
    fallbackLocale: 'en-US',
    messages: { 'zh-CN': zhCN, 'en-US': enUS },
  })
}

describe('i18n 配置', () => {
  it('中文 locale 应包含所有菜单 key', () => {
    const menuKeys = ['menu.dashboard', 'menu.content', 'menu.articles', 'menu.system', 'menu.settings']
    for (const key of menuKeys) {
      expect((zhCN as Record<string, unknown>)[key]).toBeDefined()
      expect(typeof (zhCN as Record<string, unknown>)[key]).toBe('string')
    }
  })

  it('英文 locale 应包含所有菜单 key', () => {
    const menuKeys = ['menu.dashboard', 'menu.content', 'menu.articles', 'menu.system', 'menu.settings']
    for (const key of menuKeys) {
      expect((enUS as Record<string, unknown>)[key]).toBeDefined()
      expect(typeof (enUS as Record<string, unknown>)[key]).toBe('string')
    }
  })

  it('中英文 key 集合应一致', () => {
    const zhKeys = Object.keys(zhCN).sort()
    const enKeys = Object.keys(enUS).sort()
    expect(zhKeys).toEqual(enKeys)
  })
})

describe('i18n TipTap 翻译', () => {
  it('中文应包含 tiptap.bold 等工具栏 key', () => {
    const tiptapKeys = ['tiptap.bold', 'tiptap.italic', 'tiptap.strike', 'tiptap.h1', 'tiptap.undo', 'tiptap.redo']
    for (const key of tiptapKeys) {
      expect((zhCN as Record<string, unknown>)[key]).toBeDefined()
    }
  })

  it('英文应包含 tiptap.bold 等工具栏 key', () => {
    const tiptapKeys = ['tiptap.bold', 'tiptap.italic', 'tiptap.strike', 'tiptap.h1', 'tiptap.undo', 'tiptap.redo']
    for (const key of tiptapKeys) {
      expect((enUS as Record<string, unknown>)[key]).toBeDefined()
    }
  })
})

describe('permissions 配置', () => {
  it('MENU_CONFIG 应从 permissions 导入', async () => {
    const { MENU_CONFIG } = await import('../router/permissions')
    expect(Array.isArray(MENU_CONFIG)).toBe(true)
    expect(MENU_CONFIG.length).toBeGreaterThan(0)
    for (const item of MENU_CONFIG) {
      expect(item).toHaveProperty('key')
      expect(item).toHaveProperty('label')
      expect(item.label).toMatch(/^[a-z]+\./) // i18n key format
    }
  })
})
