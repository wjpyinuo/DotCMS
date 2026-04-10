<template>
  <div class="max-w-4xl mx-auto px-4 py-12">
    <PageHeader title="搜索" />

    <SearchBox v-model="keyword" @search="handleSearch" />

    <LoadingState v-if="loading" />

    <div v-else-if="results.length">
      <p class="text-gray-500 mb-4">找到 {{ total }} 条结果</p>
      <SearchResultItem
        v-for="item in results"
        :key="item.id"
        :item="item"
      />
      <div class="mt-8 text-center">
        <a-pagination v-model:current="page" :total="total" :page-size="20" @change="handleSearch" />
      </div>
    </div>

    <EmptyState
      v-else-if="keyword"
      :message="`未找到与「${keyword}」相关的内容`"
    />
  </div>
</template>

<script setup lang="ts">
definePageMeta({ name: 'search' })

const route = useRoute()
const config = useRuntimeConfig()

const keyword = ref((route.query.q as string) || '')
const page = ref(1)
const results = ref<unknown[]>([])
const total = ref(0)
const loading = ref(false)

async function handleSearch() {
  if (!keyword.value.trim()) return
  loading.value = true
  try {
    const res = await $fetch<unknown>(`${config.public.apiBase}/api/articles`, {
      params: { keyword: keyword.value, page: page.value, pageSize: 20, status: 1 },
    })
    results.value = res?.data?.items || []
    total.value = res?.data?.pagination?.total || 0
  } catch { /* 忽略 */ }
  finally { loading.value = false }
}

if (keyword.value) handleSearch()

useSeoMeta({ title: () => keyword.value ? `搜索: ${keyword.value}` : '搜索' })
</script>
