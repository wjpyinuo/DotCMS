<template>
  <div>
    <h2 class="text-2xl font-bold mb-6">{{ t('log.title') }}</h2>

    <!-- 筛选 -->
    <div class="flex gap-4 mb-6">
      <a-select
        v-model:value="filter.module"
        :placeholder="t('log.module')"
        allowClear
        style="width: 150px"
        @change="loadData"
      >
        <a-select-option v-for="m in modules" :key="m" :value="m">{{ m }}</a-select-option>
      </a-select>
      <a-range-picker v-model:value="filter.dateRange" @change="loadData" />
    </div>

    <a-table :scroll="{ x: 'max-content' }"
      :columns="columns"
      :data-source="logs"
      :loading="loading"
      :pagination="pagination"
      row-key="id"
      @change="handleTableChange"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'detail'">
          <a-typography-text :ellipsis="{ tooltip: record.detail }" :content="record.detail" style="max-width: 300px" />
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
const logs = ref<any[]>([])
const filter = reactive({ module: undefined as string | undefined, dateRange: null as unknown })
const pagination = reactive({ current: 1, pageSize: DEFAULT_PAGE_SIZE, total: 0 })

const modules = ['install', 'auth', 'article', 'user', 'config', 'media', 'member', 'system']

const columns = computed(() => [
  { title: t('log.time'), dataIndex: 'createdAt', key: 'createdAt', width: 180 },
  { title: t('log.module'), dataIndex: 'module', key: 'module', width: 100 },
  { title: t('common.action'), dataIndex: 'action', key: 'action', width: 120 },
  { title: t('log.detail'), dataIndex: 'detail', key: 'detail' },
  { title: t('common.ip'), dataIndex: 'ip', key: 'ip', width: 140 },
])

onMounted(loadData)

async function loadData() {
  loading.value = true
  try {
    const params: Record<string, unknown> = { page: pagination.current, pageSize: pagination.pageSize }
    if (filter.module) params.module = filter.module
    if (filter.dateRange) {
      params.startDate = filter.dateRange[0].format('YYYY-MM-DD')
      params.endDate = filter.dateRange[1].format('YYYY-MM-DD')
    }
    const res = await api.get('/logs', { params })
    logs.value = res.items || res.data?.items || []
    pagination.total = res.pagination?.total || res.data?.pagination?.total || 0
  } catch {
    message.error(t('log.loadFailed'))
  } finally {
    loading.value = false
  }
}

function handleTableChange(p: unknown) {
  pagination.current = p.current
  pagination.pageSize = p.pageSize
  loadData()
}
</script>
