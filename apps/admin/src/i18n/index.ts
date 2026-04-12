import { createI18n } from 'vue-i18n'
import zhCN from './locales/zh-CN'
import enUS from './locales/en-US'

/** 支持的语言列表 */
export interface LocaleConfig {
  code: string
  name: string
  dir: 'ltr' | 'rtl'
  dateFormat: Intl.DateTimeFormatOptions
}

export const SUPPORTED_LOCALES: LocaleConfig[] = [
  {
    code: 'zh-CN',
    name: '简体中文',
    dir: 'ltr',
    dateFormat: { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' },
  },
  {
    code: 'en-US',
    name: 'English',
    dir: 'ltr',
    dateFormat: { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' },
  },
  // RTL 语言示例（需添加对应翻译文件）
  // {
  //   code: 'ar-SA',
  //   name: 'العربية',
  //   dir: 'rtl',
  //   dateFormat: { year: 'numeric', month: 'long', day: 'numeric' },
  // },
  // {
  //   code: 'he-IL',
  //   name: 'עברית',
  //   dir: 'rtl',
  //   dateFormat: { year: 'numeric', month: 'long', day: 'numeric' },
  // },
]

export const i18n = createI18n({
  legacy: false,
  locale: localStorage.getItem('locale') || 'zh-CN',
  fallbackLocale: 'zh-CN',
  messages: {
    'zh-CN': zhCN,
    'en-US': enUS,
  },
})

/**
 * 切换语言
 * 自动处理：
 *   1. 设置 vue-i18n locale
 *   2. 更新 HTML dir 属性（RTL 支持）
 *   3. 更新 html lang 属性
 *   4. 持久化到 localStorage
 */
export function setLocale(locale: string) {
  const config = SUPPORTED_LOCALES.find(l => l.code === locale)
  if (!config) {
    console.warn(`[i18n] Unsupported locale: ${locale}`)
    return
  }

  i18n.global.locale.value = locale as 'zh-CN' | 'en-US'
  localStorage.setItem('locale', locale)

  // RTL 支持：更新 HTML dir 属性
  document.documentElement.setAttribute('dir', config.dir)
  document.documentElement.setAttribute('lang', locale)
}

/**
 * 格式化日期（locale-aware）
 */
export function formatDate(date: Date | string, options?: Intl.DateTimeFormatOptions): string {
  const locale = i18n.global.locale.value
  const config = SUPPORTED_LOCALES.find(l => l.code === locale)
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleString(locale, options || config?.dateFormat)
}

/**
 * 格式化数字（locale-aware）
 */
export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  const locale = i18n.global.locale.value
  return value.toLocaleString(locale, options)
}

/**
 * 获取当前语言的文本方向
 */
export function getCurrentDir(): 'ltr' | 'rtl' {
  const locale = i18n.global.locale.value
  const config = SUPPORTED_LOCALES.find(l => l.code === locale)
  return config?.dir || 'ltr'
}
