// Minimal Theme — 极简黑白风格
export default defineNuxtConfig({
  app: {
    head: {
      link: [
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Noto+Serif:wght@400;700&display=swap' },
      ],
    },
  },
  css: ['~/assets/css/theme.css'],
})
