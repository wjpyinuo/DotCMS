<template>
  <NuxtLink
    :to="`/articles/${article.slug}`"
    class="group bg-white rounded-xl shadow-sm hover:shadow-lg transition-all overflow-hidden"
  >
    <img
      v-if="article.cover"
      :src="article.cover"
      :alt="article.title"
      class="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-300"
    />
    <div class="p-6">
      <span
        v-if="article.category"
        class="text-xs text-blue-600 bg-blue-50 px-2 py-1 rounded"
      >
        {{ article.category.name }}
      </span>
      <h2 class="mt-2 text-lg font-semibold text-gray-900 group-hover:text-blue-600 transition-colors line-clamp-2">
        {{ article.title }}
      </h2>
      <p class="mt-2 text-gray-500 text-sm line-clamp-2">{{ article.excerpt }}</p>
      <div v-if="showMeta" class="mt-3 flex items-center text-xs text-gray-400 space-x-3">
        <span v-if="article.author">{{ article.author.nickname }}</span>
        <span v-if="article.publishedAt">{{ formatDate(article.publishedAt) }}</span>
        <span>{{ article.viewCount }} 阅读</span>
      </div>
    </div>
  </NuxtLink>
</template>

<script setup lang="ts">
interface Props {
  article: {
    id: string
    title: string
    slug: string
    excerpt?: string
    cover?: string
    viewCount?: number
    publishedAt?: string
    category?: { name: string }
    author?: { nickname: string }
  }
  showMeta?: boolean
}

withDefaults(defineProps<Props>(), {
  showMeta: false,
})

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
}
</script>
