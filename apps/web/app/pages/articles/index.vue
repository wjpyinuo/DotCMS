<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
    <PageHeader :title="$t('article.list_title')" />
    <ContentGrid :cols="3">
      <ArticleCard
        v-for="article in articles"
        :key="article.id"
        :article="article"
      />
    </ContentGrid>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ name: 'articles-index' })

const route = useRoute()
const { data: articles } = useApiData('/api/articles', {
  query: { page: () => route.query.page ?? 1, pageSize: 12 },
  transform: (res: Record<string, unknown>) => res?.data?.items ?? [],
})
useSeoMeta({ title: () => $t('article.list_title') })
</script>
