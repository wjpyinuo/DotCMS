<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
    <h1 class="text-3xl font-bold text-gray-900 mb-8">资讯中心</h1>
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
      <ArticleCard
        v-for="article in articles"
        :key="article.id"
        :article="article"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ name: 'articles-index' })

const route = useRoute()
const { data: articles } = useApiData('/api/articles', {
  query: { page: () => route.query.page ?? 1, pageSize: 12 },
  transform: (res: any) => res?.data?.items ?? [],
})
useSeoMeta({ title: '资讯中心' })
</script>
