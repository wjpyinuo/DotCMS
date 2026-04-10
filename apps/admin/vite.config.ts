import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import UnoCSS from 'unocss/vite'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { AntDesignVueComponentResolver } from 'unplugin-vue-components/resolvers'
import { visualizer } from 'rollup-plugin-visualizer'
import { resolve } from 'path'

export default defineConfig({
  plugins: [
    vue(),
    UnoCSS(),
    // 自动导入 Vue/Router/Pinia API
    AutoImport({
      imports: ['vue', 'vue-router', 'pinia'],
      dts: 'src/auto-imports.d.ts',
    }),
    // 自动导入 Ant Design Vue 组件（按需）
    Components({
      resolvers: [AntDesignVueComponentResolver()],
      dts: 'src/components.d.ts',
    }),
    // Bundle 分析（ANALYZE=true 时启用）
    process.env.ANALYZE && visualizer({
      open: true,
      gzipSize: true,
      brotliSize: true,
      filename: 'dist/stats.html',
    }),
  ],
  resolve: {
    alias: { '@': resolve(__dirname, 'src') },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    minify: 'esbuild',
    target: 'es2022',
    chunkSizeWarningLimit: 800,
    cssCodeSplit: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            // Vue 核心
            if (id.includes('vue/') || id.includes('vue-router') || id.includes('pinia')) {
              return 'vue-vendor'
            }
            // Ant Design 图标（独立分包，按需加载）
            if (id.includes('@ant-design/icons-vue')) {
              return 'antd-icons'
            }
            // Ant Design 组件（按组件自动 tree-shake）
            if (id.includes('ant-design-vue')) {
              return 'antd-vendor'
            }
            // 国际化
            if (id.includes('vue-i18n')) {
              return 'i18n-vendor'
            }
            // 其他第三方
            return 'vendor'
          }
        },
      },
    },
  },
})
