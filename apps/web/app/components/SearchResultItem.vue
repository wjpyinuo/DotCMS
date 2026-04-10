<template>
  <div class="mb-6 p-6 bg-white rounded-lg shadow-sm hover:shadow-md transition-shadow">
    <NuxtLink
      :to="`/articles/${item.slug}`"
      class="text-xl font-semibold text-blue-600 hover:text-blue-700"
    >
      {{ item.title }}
    </NuxtLink>
    <p class="text-gray-500 mt-2 line-clamp-2">{{ item.excerpt }}</p>
    <div class="mt-2 text-sm text-gray-400">
      {{ formattedDate }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface SearchItem {
  id: string
  slug: string
  title: string
  excerpt?: string
  publishedAt?: string
  createdAt?: string
}

const props = defineProps<{
  item: SearchItem
}>()

const formattedDate = computed(() => {
  const d = props.item.publishedAt || props.item.createdAt
  return d ? new Date(d).toLocaleDateString('zh-CN') : ''
})
</script>
