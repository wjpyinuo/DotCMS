<template>
  <div class="min-h-screen flex flex-col">
    <header class="bg-white shadow-sm sticky top-0 z-50">
      <nav class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <NuxtLink to="/" class="text-xl font-bold text-gray-900">
          {{ siteName }}
        </NuxtLink>
        <div class="hidden md:flex items-center space-x-8">
          <NuxtLink
            v-for="item in headerNav"
            :key="item.url"
            :to="item.url"
            class="text-gray-600 hover:text-gray-900 transition-colors"
          >
            {{ item.label }}
          </NuxtLink>
        </div>
        <div class="hidden md:flex items-center space-x-4">
          <NuxtLink to="/search" class="text-gray-500 hover:text-gray-700">
            <Icon name="heroicons:magnifying-glass" class="w-5 h-5" />
          </NuxtLink>
          <NuxtLink
            v-if="!isLoggedIn"
            to="/login"
            class="text-sm text-blue-600 hover:text-blue-700 font-medium"
          >
            登录
          </NuxtLink>
          <NuxtLink v-else to="/member" class="text-sm text-gray-600 hover:text-gray-900">
            会员中心
          </NuxtLink>
        </div>
      </nav>
    </header>

    <main class="flex-1">
      <slot />
    </main>

    <footer class="bg-gray-900 text-gray-400 py-12">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <h3 class="text-white font-semibold mb-4">{{ siteName }}</h3>
            <p class="text-sm">企业级智能建站系统</p>
          </div>
          <div>
            <h4 class="text-white font-semibold mb-4">底部导航</h4>
            <ul class="space-y-2 text-sm">
              <li v-for="item in footerNav" :key="item.url">
                <NuxtLink :to="item.url" class="hover:text-white transition-colors">{{ item.label }}</NuxtLink>
              </li>
            </ul>
          </div>
          <div>
            <h4 class="text-white font-semibold mb-4">联系我们</h4>
            <p class="text-sm">contact@example.com</p>
          </div>
        </div>
        <div class="border-t border-gray-800 mt-8 pt-8 text-center text-sm">
          &copy; {{ new Date().getFullYear() }} {{ siteName }}. All rights reserved.
        </div>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
const config = useRuntimeConfig()
const siteName = ref('DotCMS')
const isLoggedIn = ref(false)

// 从 API 获取导航（Nuxt 4: 使用 onResponseError 安全处理）
const { data: navData } = await useFetch<any>(`${config.public.apiBase}/api/navigations`, {
  onResponseError() {
    // 导航获取失败时静默降级
  },
})
const navigations = computed(() => navData.value?.data || [])

const headerNav = computed(() => {
  const nav = navigations.value?.find((n: any) => n.location === 'header')
  return nav ? JSON.parse(nav.items || '[]') : [
    { label: '首页', url: '/' },
    { label: '资讯', url: '/articles' },
    { label: '产品', url: '/products' },
  ]
})

const footerNav = computed(() => {
  const nav = navigations.value?.find((n: any) => n.location === 'footer')
  return nav ? JSON.parse(nav.items || '[]') : [
    { label: '首页', url: '/' },
    { label: '隐私政策', url: '/pages/privacy' },
    { label: '服务条款', url: '/pages/terms' },
  ]
})

// 检查登录状态（客户端）
if (import.meta.client) {
  isLoggedIn.value = !!localStorage.getItem('token')
}
</script>

<style scoped>
/* Nuxt 4 页面过渡 */
.page-enter-active,
.page-leave-active {
  transition: opacity 0.2s ease;
}
.page-enter-from,
.page-leave-to {
  opacity: 0;
}
</style>
