// Corporate Theme — 企业官网风格
export default defineNuxtConfig({
  app: {
    head: {
      link: [
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;500;700&display=swap' },
      ],
    },
  },
  css: ['~/assets/css/theme.css'],
})
