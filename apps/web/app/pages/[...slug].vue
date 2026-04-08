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
const config = useRuntimeConfig()
const route = useRoute()
const slug = route.params.slug as string[]

const { data: resp } = await useFetch<any>(`${config.public.apiBase}/api/pages`)
const page = computed(() => {
  const items = resp.value?.data?.items ?? []
  return items.find((p: any) => p.slug === slug.join('/')) ?? null
})

useSeoMeta({
  title: () => page.value?.seoTitle || page.value?.title || '页面不存在',
})
</script>
