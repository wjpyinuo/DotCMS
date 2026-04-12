<template>
  <div v-if="page">
    <!-- 块式内容渲染 -->
    <PageRenderer v-if="isBlockContent" :content="page.content" />
    <!-- 传统 HTML 内容 -->
    <div v-else class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <h1 class="text-4xl font-bold text-gray-900 mb-8">{{ page.title }}</h1>
      <div class="prose prose-lg max-w-none" :innerHTML="safeHtml(page.content)" />
    </div>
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

const { data: resp } = await useFetch<unknown>(
  () => `${config.public.apiBase}/api/pages/slug/${slug.value}`,
  { onResponseError() { /* 404 静默降级 */ } },
)
const page = computed(() => resp.value?.data ?? null)

// 判断是否为块式 JSON 内容
const isBlockContent = computed(() => {
  if (!page.value?.content) return false
  const trimmed = page.value.content.trim()
  return trimmed.startsWith('[') && trimmed.endsWith(']')
})

useSeoMeta({
  title: () => page.value?.seoTitle || page.value?.title || '页面不存在',
})
</script>
