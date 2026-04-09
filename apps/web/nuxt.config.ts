// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  // ---- Nuxt 4 兼容性 ----
  compatibilityDate: '2026-04-01',
  future: { compatibilityVersion: 4 },

  modules: [
    '@nuxtjs/tailwindcss',
    '@nuxtjs/seo',
    '@pinia/nuxt',
    '@nuxt/icon',
  ],

  // ---- Pinia 3 配置 ----
  pinia: {
    storesDirs: ['./stores/**'],
  },

  site: {
    url: process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3001',
    name: 'DotCMS',
  },

  app: {
    head: {
      charset: 'utf-8',
      viewport: 'width=device-width, initial-scale=1',
      htmlAttrs: { lang: 'zh-CN' },
    },
    // Nuxt 4: 页面过渡动画
    pageTransition: { name: 'page', mode: 'out-in' },
  },

  runtimeConfig: {
    public: {
      apiBase: process.env.NUXT_PUBLIC_API_BASE || 'http://localhost:3000',
    },
  },

  routeRules: {
    '/':              { prerender: true },
    '/articles/**':   { isr: 60 },
    '/products/**':   { isr: 300 },
    '/pages/**':      { isr: 300 },
    '/member/**':     { ssr: false },
  },

  nitro: {
    compressPublicAssets: true,
  },

  // ---- Nuxt 4: 类型安全路由 ----
  experimental: {
    typedPages: true,
  },

  devtools: { enabled: true },
})
