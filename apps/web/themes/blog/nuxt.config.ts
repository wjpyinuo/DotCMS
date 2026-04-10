// Blog Theme — 写作风格，专注阅读体验
export default defineNuxtConfig({
  app: {
    head: {
      link: [
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Merriweather:wght@400;700&family=Source+Sans+Pro:wght@400;600&display=swap' },
      ],
    },
  },
  css: ['~/assets/css/theme.css'],
})
