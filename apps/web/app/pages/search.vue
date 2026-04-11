<template>
  <div class="max-w-6xl mx-auto px-4 py-12">
    <PageHeader title="搜索" />

    <SearchBox v-model="keyword" @search="handleSearch" />

    <!-- 自动补全建议 -->
    <div v-if="suggestions.length && keyword" class="mb-4 flex flex-wrap gap-2">
      <span class="text-gray-500 text-sm">建议：</span>
      <a-tag
        v-for="s in suggestions"
        :key="s"
        class="cursor-pointer"
        @click="keyword = s; handleSearch()"
      >{{ s }}</a-tag>
    </div>

    <div class="flex gap-6 mt-6">
      <!-- Facet 侧边栏 -->
      <div class="w-56 flex-shrink-0" v-if="facetDistribution && Object.keys(facetDistribution).length">
        <a-card size="small" :title="'筛选'" class="mb-4">
          <!-- 实体类型 Facet -->
          <div v-if="facetDistribution.entityType" class="mb-4">
            <div class="font-medium text-sm mb-2">类型</div>
            <a-checkbox-group v-model:value="selectedEntityTypes" @change="handleSearch">
              <div v-for="(count, type) in facetDistribution.entityType" :key="type" class="mb-1">
                <a-checkbox :value="type">
                  {{ entityLabels[type] || type }}
                  <span class="text-gray-400 text-xs">({{ count }})</span>
                </a-checkbox>
              </div>
            </a-checkbox-group>
          </div>

          <!-- 分类 Facet -->
          <div v-if="facetDistribution.categoryId && Object.keys(facetDistribution.categoryId).length">
            <div class="font-medium text-sm mb-2">分类</div>
            <a-checkbox-group v-model:value="selectedCategories" @change="handleSearch">
              <div v-for="(count, catId) in facetDistribution.categoryId" :key="catId" class="mb-1">
                <a-checkbox :value="catId">
                  {{ categoryNameMap[catId] || catId }}
                  <span class="text-gray-400 text-xs">({{ count }})</span>
                </a-checkbox>
              </div>
            </a-checkbox-group>
          </div>
        </a-card>
      </div>

      <!-- 搜索结果 -->
      <div class="flex-1">
        <LoadingState v-if="loading" />

        <div v-else-if="results.length">
          <div class="flex justify-between items-center mb-4">
            <p class="text-gray-500">
              找到 <strong>{{ totalHits }}</strong> 条结果
              <span class="text-xs text-gray-400 ml-2">({{ processingTimeMs }}ms)</span>
              <a-tag v-if="searchSource" size="small" class="ml-2">{{ searchSource }}</a-tag>
            </p>
            <a-select v-model:value="sortBy" style="width: 160px" @change="handleSearch">
              <a-select-option value="">相关度排序</a-select-option>
              <a-select-option value="publishedAt:desc">最新发布</a-select-option>
              <a-select-option value="viewCount:desc">最多浏览</a-select-option>
            </a-select>
          </div>

          <SearchResultItem
            v-for="item in results"
            :key="item.id"
            :item="item"
          />

          <div class="mt-8 text-center">
            <a-pagination
              v-model:current="page"
              :total="totalHits"
              :page-size="20"
              @change="handleSearch"
            />
          </div>
        </div>

        <EmptyState
          v-else-if="keyword"
          :message="`未找到与「${keyword}」相关的内容`"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ name: 'search' })

const route = useRoute()
const config = useRuntimeConfig()

const keyword = ref((route.query.q as string) || '')
const page = ref(1)
const sortBy = ref('')
const results = ref<any[]>([])
const totalHits = ref(0)
const loading = ref(false)
const processingTimeMs = ref(0)
const searchSource = ref('')
const suggestions = ref<string[]>([])
const facetDistribution = ref<Record<string, Record<string, number>>>({})
const selectedEntityTypes = ref<string[]>([])
const selectedCategories = ref<string[]>([])

const entityLabels: Record<string, string> = {
  articles: '文章',
  pages: '页面',
  products: '商品',
  categories: '分类',
}

const categoryNameMap = ref<Record<string, string>>({})

let suggestTimer: ReturnType<typeof setTimeout> | null = null

// 实时自动补全
watch(keyword, (val) => {
  if (suggestTimer) clearTimeout(suggestTimer)
  if (val.length >= 2) {
    suggestTimer = setTimeout(fetchSuggestions, 300)
  } else {
    suggestions.value = []
  }
})

async function fetchSuggestions() {
  try {
    const res = await $fetch<any>(`${config.public.apiBase}/api/v1/search/suggest`, {
      params: { q: keyword.value, limit: 5 },
    })
    suggestions.value = res?.data?.suggestions || []
  } catch { suggestions.value = [] }
}

async function handleSearch() {
  if (!keyword.value.trim()) return
  loading.value = true
  try {
    const params: Record<string, unknown> = {
      q: keyword.value,
      page: page.value,
      limit: 20,
      scope: 'all',
    }
    if (sortBy.value) params.sortBy = sortBy.value

    const res = await $fetch<any>(`${config.public.apiBase}/api/v1/search`, { params })
    const data = res?.data || {}
    results.value = data.hits || []
    totalHits.value = data.totalHits || 0
    processingTimeMs.value = data.processingTimeMs || 0
    searchSource.value = data.source || ''
    facetDistribution.value = data.facetDistribution || {}
    suggestions.value = []
  } catch { /* 忽略 */ }
  finally { loading.value = false }
}

// 初始搜索
if (keyword.value) handleSearch()

useSeoMeta({ title: () => keyword.value ? `搜索: ${keyword.value}` : '搜索' })
</script>
