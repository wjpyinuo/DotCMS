// Corporate Theme — 企业官网风格
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))

export default defineNuxtConfig({
  app: {
    head: {
      link: [
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;500;700&display=swap' },
      ],
    },
  },
  css: [resolve(__dirname, 'assets/css/theme.css')],
})
