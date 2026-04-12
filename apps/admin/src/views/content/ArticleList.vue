<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h2 class="text-2xl font-bold">{{ t('article.title') }}</h2>
      <a-button type="primary" @click="$router.push('/articles/create')">{{ t('article.create') }}</a-button>
    </div>

    <div class="mb-4 flex flex-wrap gap-4">
      <a-input-search
        v-model:value="keyword"
        :placeholder="t('article.search')"
        style="width: 100%; max-width: 300px"
        @search="fetchArticles"
        allow-clear
      />
      <a-select
        v-model:value="statusFilter"
        style="width: 120px"
        @change="fetchArticles"
        allow-clear
        :placeholder="t('common.status')"
      >
        <a-select-option :value="1">{{ t('article.published') }}</a-select-option>
        <a-select-option :value="0">{{ t('article.draft') }}</a-select-option>
      </a-select>
    </div>

    <a-table :scroll="{ x: 'max-content' }"
      :columns="columns"
      :data-source="articles"
      :loading="loading"
      :pagination="pagination"
      @change="handleTableChange"
      row-key="id"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'title'">
          <a @click="$router.push(`/articles/${record.id}`)" class="text-blue-600 hover:underline">
            {{ record.title }}
          </a>
        </template>
        <template v-if="column.key === 'status'">
          <a-tag :color="record.status === 1 ? 'green' : 'orange'">
            {{ record.status === 1 ? t('article.published') : t('article.draft') }}
          </a-tag>
        </template>
        <template v-if="column.key === 'action'">
          <a-space>
            <a @click="$router.push(`/articles/${record.id}`)">{{ t('common.edit') }}</a>
            <a-popconfirm :title="t('deleteConfirm')" @confirm="handleDelete(record.id)">
              <a class="text-red-500">{{ t('common.delete') }}</a>
            </a-popconfirm>
          </a-space>
        </template>
      </template>
    </a-table>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, computed } from 'vue'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import { message } from 'ant-design-vue'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import { useI18n } from 'vue-i18n'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import api from '@/api'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'

const { t } = useI18n()
const loading = ref(false)
const articles = ref([])
const keyword = ref('')
const statusFilter = ref<number | undefined>(undefined)
const pagination = reactive({ current: 1, pageSize: DEFAULT_PAGE_SIZE, total: 0 })

const columns = computed(() => [
  { title: t('common.title'), dataIndex: 'title', key: 'title', ellipsis: true },
  { title: t('article.category'), dataIndex: ['category', 'name'], key: 'category', width: 120 },
  { title: t('common.status'), dataIndex: 'status', key: 'status', width: 100 },
  { title: t('article.viewCount'), dataIndex: 'viewCount', key: 'viewCount', width: 80 },
  { title: t('common.action'), key: 'action', width: 150, fixed: 'right' },
])

async function fetchArticles() {
  loading.value = true
  try {
    const res = await api.get('/articles', {
      params: {
        page: pagination.current,
        pageSize: pagination.pageSize,
        keyword: keyword.value || undefined,
        status: statusFilter.value,
      },
    })
    articles.value = res.data?.items || []
    pagination.total = res.data?.pagination?.total || 0
  } finally {
    loading.value = false
  }
}

async function handleDelete(id: string) {
  await api.delete(`/articles/${id}`)
  message.success(t('deleteSuccess'))
  fetchArticles()
}

function handleTableChange(pag: unknown) {
  pagination.current = pag.current
  pagination.pageSize = pag.pageSize
  fetchArticles()
}

onMounted(fetchArticles)
</script>
