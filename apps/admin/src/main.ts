import { createApp } from 'vue'
import { createPinia } from 'pinia'
import 'ant-design-vue/dist/reset.css'
import './styles/tokens.css'
import 'virtual:uno.css'
import App from './App.vue'
import router from './router'
import { i18n } from './i18n'

const app = createApp(App)

// 全局错误处理 — 防止组件异常导致白屏
app.config.errorHandler = (err, instance, info) => {
  console.error('[Vue Error]', err, info)
  // 可扩展：上报到 Sentry / 自定义监控
}

app.use(createPinia())
app.use(router)
app.use(i18n)
// Ant Design Vue 组件由 unplugin-vue-components 按需自动导入
app.mount('#app')
