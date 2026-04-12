// Minimal Theme — 极简黑白风格
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))

export default defineNuxtConfig({
  app: {
    head: {
      link: [
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Noto+Serif:wght@400;700&display=swap' },
      ],
    },
  },
  css: [resolve(__dirname, 'assets/css/theme.css')],
})
