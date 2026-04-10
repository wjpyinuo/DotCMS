<template>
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
</template>

<script setup lang="ts">
const siteName = ref('DotCMS')
const isLoggedIn = ref(false)

const { data: navData } = useApiData('/api/navigations')
const navigations = computed(() => navData.value || [])

const headerNav = computed(() => {
  const nav = navigations.value?.find((n: Record<string, unknown>) => n.location === 'header')
  return nav ? JSON.parse(nav.items || '[]') : [
    { label: '首页', url: '/' },
    { label: '资讯', url: '/articles' },
    { label: '产品', url: '/products' },
  ]
})

// 登录状态通过 API 校验（纯 cookie 模式）
if (import.meta.client) {
  const config = useRuntimeConfig()
  $fetch(`${config.public.apiBase}/api/auth/me`, { credentials: 'include' })
    .then(() => { isLoggedIn.value = true })
    .catch(() => { isLoggedIn.value = false })
}
</script>
