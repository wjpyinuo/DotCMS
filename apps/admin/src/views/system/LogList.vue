<template>
  <div>
    <h2 class="text-2xl font-bold mb-6">操作日志</h2>

    <!-- 筛选 -->
    <div class="flex gap-4 mb-6">
      <a-select v-model:value="filter.module" placeholder="模块" allowClear style="width: 150px" @change="loadData">
        <a-select-option v-for="m in modules" :key="m" :value="m">{{ m }}</a-select-option>
      </a-select>
      <a-range-picker v-model:value="filter.dateRange" @change="loadData" />
    </div>

    <a-table :columns="columns" :data-source="logs" :loading="loading" :pagination="pagination" row-key="id"
      @change="handleTableChange">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'detail'">
          <a-typography-text :ellipsis="{ tooltip: record.detail }" :content="record.detail" style="max-width: 300px" />
        </template>
      </template>
    </a-table>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { message } from 'ant-design-vue'
import api from '@/api'
import dayjs from 'dayjs'

const loading = ref(false)
const logs = ref<any[]>([])
const filter = reactive({ module: undefined as string | undefined, dateRange: null as any })
const pagination = reactive({ current: 1, pageSize: 20, total: 0 })

const modules = ['install', 'auth', 'article', 'user', 'config', 'media', 'member', 'system']

const columns = [
  { title: '时间', dataIndex: 'createdAt', key: 'createdAt', width: 180 },
  { title: '模块', dataIndex: 'module', key: 'module', width: 100 },
  { title: '操作', dataIndex: 'action', key: 'action', width: 120 },
  { title: '详情', dataIndex: 'detail', key: 'detail' },
  { title: 'IP', dataIndex: 'ip', key: 'ip', width: 140 },
]

onMounted(loadData)

async function loadData() {
  loading.value = true
  try {
    const params: any = { page: pagination.current, pageSize: pagination.pageSize }
    if (filter.module) params.module = filter.module
    if (filter.dateRange) {
      params.startDate = filter.dateRange[0].format('YYYY-MM-DD')
      params.endDate = filter.dateRange[1].format('YYYY-MM-DD')
    }
    const res = await api.get('/logs', { params })
    logs.value = res.items || res.data?.items || []
    pagination.total = res.pagination?.total || res.data?.pagination?.total || 0
  } catch { message.error('加载失败') }
  finally { loading.value = false }
}

function handleTableChange(p: any) {
  pagination.current = p.current
  pagination.pageSize = p.pageSize
  loadData()
}
</script>
