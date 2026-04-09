// https://nuxt.com/docs/api/configuration/nuxt-config
import themeConfig from './theme.config'

// 解析当前激活主题
const activeTheme = themeConfig.active || 'default'
const themeLayer = `./themes/${activeTheme}`

export default defineNuxtConfig({
  // ---- 主题系统：通过 Nuxt Layer 加载 ----
  extends: [themeLayer],

  // ---- Nuxt 4 兼容性 ----
  compatibilityDate: '2026-04-01',
  future: { compatibilityVersion: 4 },

  modules: [
    '@nuxtjs/tailwindcss',
    '@nuxtjs/seo',
    '@pinia/nuxt',
    '@nuxt/icon',
    '@nuxtjs/i18n',
  ],

  // ---- Pinia 3 配置 ----
  pinia: {
    storesDirs: ['./stores/**'],
  },

  site: {
    url: process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3001',
    name: 'DotCMS',
    description: 'DotCMS 企业级智能建站系统',
    defaultLocale: 'zh-CN',
  },

  // ---- SEO 配置 ----
  robots: {
    allow: ['/'],
    disallow: ['/admin/', '/member/', '/api/'],
    sitemap: '/sitemap.xml',
  },

  sitemap: {
    sources: ['/api/sitemap'],
    cacheMaxAgeSeconds: 3600,
  },

  ogImage: {
    enabled: true,
  },

  schemaOrg: {
    identity: {
      type: 'Organization',
      name: 'DotCMS',
      url: process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3001',
    },
  },

  app: {
    head: {
      charset: 'utf-8',
      viewport: 'width=device-width, initial-scale=1',
      htmlAttrs: { lang: 'zh-CN' },
      meta: [
        { name: 'theme-color', content: '#3b82f6' },
        { name: 'format-detection', content: 'telephone=no' },
      ],
    },
    // Nuxt 4: 页面过渡动画
    pageTransition: { name: 'page', mode: 'out-in' },
  },

  runtimeConfig: {
    public: {
      apiBase: process.env.NUXT_PUBLIC_API_BASE || 'http://localhost:3000',
      theme: activeTheme,
    },
  },

  routeRules: {
    '/':              { prerender: true },
    '/articles/**':   { isr: 60, swr: 300 },
    '/products/**':   { isr: 300, swr: 600 },
    '/pages/**':      { isr: 300, swr: 600 },
    '/member/**':     { ssr: false },
    '/search':        { ssr: false },
  },

  nitro: {
    compressPublicAssets: true,
  },

  // ---- Nuxt 4: 类型安全路由 ----
  experimental: {
    typedPages: true,
  },

  devtools: { enabled: true },

  // ---- i18n 配置 ----
  i18n: {
    locales: [
      { code: 'zh-CN', name: '中文', file: 'zh-CN.json', dir: 'ltr' },
      { code: 'en-US', name: 'English', file: 'en-US.json', dir: 'ltr' },
    ],
    defaultLocale: 'zh-CN',
    lazy: true,
    langDir: 'i18n/locales/',
    strategy: 'prefix_except_default',
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'i18n_locale',
      fallbackLocale: 'zh-CN',
      redirectOn: 'root',
    },
    // 自动注入 hreflang + canonical
    seo: true,
  },
})
