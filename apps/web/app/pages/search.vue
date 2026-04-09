<template>
  <div class="max-w-4xl mx-auto px-4 py-12">
    <h1 class="text-3xl font-bold text-gray-900 mb-8">搜索</h1>

    <!-- 搜索框 -->
    <div class="mb-8">
      <a-input-search
        v-model:value="keyword"
        placeholder="搜索文章、产品..."
        size="large"
        enter-button="搜索"
        @search="handleSearch"
      />
    </div>

    <!-- 搜索结果 -->
    <div v-if="loading" class="text-center py-12">
      <a-spin size="large" />
    </div>

    <div v-else-if="results.length">
      <p class="text-gray-500 mb-4">找到 {{ total }} 条结果</p>
      <div
        v-for="item in results"
        :key="item.id"
        class="mb-6 p-6 bg-white rounded-lg shadow-sm hover:shadow-md transition-shadow"
      >
        <NuxtLink :to="`/articles/${item.slug}`" class="text-xl font-semibold text-blue-600 hover:text-blue-700">
          {{ item.title }}
        </NuxtLink>
        <p class="text-gray-500 mt-2 line-clamp-2">{{ item.excerpt }}</p>
        <div class="mt-2 text-sm text-gray-400">
          {{ formatDate(item.publishedAt || item.createdAt) }}
        </div>
      </div>
      <div class="mt-8 text-center">
        <a-pagination v-model:current="page" :total="total" :page-size="20" @change="handleSearch" />
      </div>
    </div>

    <div v-else-if="keyword" class="text-center py-12 text-gray-500">
      未找到与「{{ keyword }}」相关的内容
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ name: 'search' })

const route = useRoute()
const config = useRuntimeConfig()

const keyword = ref((route.query.q as string) || '')
const page = ref(1)
const results = ref<any[]>([])
const total = ref(0)
const loading = ref(false)

async function handleSearch() {
  if (!keyword.value.trim()) return
  loading.value = true
  try {
    const res = await $fetch<any>(`${config.public.apiBase}/api/articles`, {
      params: { keyword: keyword.value, page: page.value, pageSize: 20, status: 1 },
    })
    results.value = res?.data?.items || []
    total.value = res?.data?.pagination?.total || 0
  } catch { /* 忽略 */ }
  finally { loading.value = false }
}

function formatDate(d: string) {
  return d ? new Date(d).toLocaleDateString('zh-CN') : ''
}

// URL 带搜索词时自动搜索
if (keyword.value) handleSearch()

useSeoMeta({ title: () => keyword.value ? `搜索: ${keyword.value}` : '搜索' })
</script>
