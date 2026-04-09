// Default Theme — DotCMS 默认主题
// 现代商务风格，蓝色主调
export default defineNuxtConfig({
  app: {
    head: {
      link: [
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap' },
      ],
    },
  },
  css: ['~/assets/css/theme.css'],
})
