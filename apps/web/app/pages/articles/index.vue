<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
    <h1 class="text-3xl font-bold text-gray-900 mb-8">资讯中心</h1>
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
      <NuxtLink
        v-for="article in articles"
        :key="article.id"
        :to="`/articles/${article.slug}`"
        class="group bg-white rounded-xl shadow-sm hover:shadow-lg transition-all overflow-hidden"
      >
        <img v-if="article.cover" :src="article.cover" :alt="article.title"
          class="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-300" />
        <div class="p-6">
          <span v-if="article.category" class="text-xs text-blue-600 bg-blue-50 px-2 py-1 rounded">
            {{ article.category.name }}
          </span>
          <h2 class="mt-2 text-lg font-semibold text-gray-900 group-hover:text-blue-600 transition-colors line-clamp-2">
            {{ article.title }}
          </h2>
          <p class="mt-2 text-gray-500 text-sm line-clamp-2">{{ article.excerpt }}</p>
        </div>
      </NuxtLink>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ name: 'articles-index' })

const config = useRuntimeConfig()
const route = useRoute()
const { data } = await useFetch<any>(`${config.public.apiBase}/api/articles`, {
  query: { page: () => route.query.page ?? 1, pageSize: 12 },
})
const articles = computed(() => data.value?.data?.items ?? [])
useSeoMeta({ title: '资讯中心' })
</script>
