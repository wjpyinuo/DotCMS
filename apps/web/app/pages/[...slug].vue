<template>
  <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12" v-if="page">
    <h1 class="text-4xl font-bold text-gray-900 mb-8">{{ page.title }}</h1>
    <div class="prose prose-lg max-w-none" v-html="page.content"></div>
  </div>
  <div v-else class="max-w-4xl mx-auto px-4 py-24 text-center">
    <h1 class="text-6xl font-bold text-gray-300">404</h1>
    <p class="mt-4 text-gray-500">页面不存在</p>
    <NuxtLink to="/" class="mt-6 inline-block text-blue-600 hover:underline">返回首页</NuxtLink>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ name: 'catchall-slug' })

const config = useRuntimeConfig()
const route = useRoute()
const slug = computed(() => {
  const params = route.params.slug
  return Array.isArray(params) ? params.join('/') : (params || '')
})

// Nuxt 4: URL 使用 getter 函数确保路由参数变化时重新请求
const { data: resp } = await useFetch<any>(
  () => `${config.public.apiBase}/api/pages/slug/${slug.value}`,
  { onResponseError() { /* 404 静默降级 */ } },
)
const page = computed(() => resp.value?.data ?? null)

useSeoMeta({
  title: () => page.value?.seoTitle || page.value?.title || '页面不存在',
})
</script>
