<template>
  <article class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12" v-if="article">
    <header class="mb-8">
      <span v-if="article.category" class="text-sm text-blue-600 bg-blue-50 px-3 py-1 rounded">
        {{ article.category.name }}
      </span>
      <h1 class="mt-4 text-4xl font-bold text-gray-900">{{ article.title }}</h1>
      <div class="mt-4 flex items-center text-sm text-gray-500 space-x-4">
        <span>{{ article.author?.nickname }}</span>
        <time>{{ article.publishedAt || article.createdAt }}</time>
        <span>{{ article.viewCount }} 次阅读</span>
      </div>
    </header>
    <img v-if="article.cover" :src="article.cover" :alt="article.title" class="w-full rounded-xl mb-8" />
    <div class="prose prose-lg max-w-none" :innerHTML="safeHtml(article.content)"></div>
  </article>
  <div v-else class="max-w-4xl mx-auto px-4 py-24 text-center text-gray-500">文章不存在</div>
</template>

<script>
import { useSafeHtml } from '~/composables/useSafeHtml' setup lang="ts">
definePageMeta({ name: 'articles-detail' })

const config = useRuntimeConfig()
const route = useRoute()
const slug = computed(() => route.params.slug as string)

const { data: articleResp } = await useFetch<unknown>(
  () => `${config.public.apiBase}/api/articles/slug/${slug.value}`,
  { onResponseError() {} },
)
const article = computed(() => articleResp.value?.data ?? null)

useSeoMeta({
  title: () => article.value?.seoTitle || article.value?.title || '文章详情',
  description: () => article.value?.seoDesc || article.value?.excerpt,
  ogImage: () => article.value?.cover,
})
</script>
