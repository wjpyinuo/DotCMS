<template>
  <div>
    <h2 class="text-2xl font-bold mb-6">{{ t('audit.title') }}</h2>

    <!-- 筛选栏 -->
    <div class="flex flex-wrap gap-4 mb-6">
      <a-select
        v-model:value="filter.module"
        :placeholder="t('audit.module')"
        allowClear
        style="width: 150px"
        @change="loadData"
      >
        <a-select-option v-for="m in modules" :key="m" :value="m">{{ m }}</a-select-option>
      </a-select>
      <a-select
        v-model:value="filter.action"
        :placeholder="t('audit.action')"
        allowClear
        style="width: 150px"
        @change="loadData"
      >
        <a-select-option v-for="a in actions" :key="a" :value="a">{{ a }}</a-select-option>
      </a-select>
      <a-input
        v-model:value="filter.ip"
        :placeholder="t('common.ip')"
        allowClear
        style="width: 180px"
        @pressEnter="loadData"
      />
      <a-range-picker v-model:value="filter.dateRange" @change="loadData" />
      <a-button @click="exportCsv">
        <ExportOutlined /> {{ t('common.export') }}
      </a-button>
    </div>

    <!-- 统计卡片 -->
    <a-row :gutter="[16, 16]" class="mb-6">
      <a-col :span="6">
        <a-card size="small">
          <a-statistic :title="t('audit.totalOps')" :value="stats.total" />
        </a-card>
      </a-col>
      <a-col :span="6">
        <a-card size="small">
          <a-statistic :title="t('audit.todayOps')" :value="stats.today" />
        </a-card>
      </a-col>
      <a-col :span="6">
        <a-card size="small">
          <a-statistic :title="t('audit.uniqueUsers')" :value="stats.uniqueUsers" />
        </a-card>
      </a-col>
      <a-col :span="6">
        <a-card size="small">
          <a-statistic :title="t('audit.uniqueIPs')" :value="stats.uniqueIPs" />
        </a-card>
      </a-col>
    </a-row>

    <!-- 审计日志表 -->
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
          <a-typography-text :ellipsis="{ tooltip: record.detail }" :content="record.detail" style="max-width: 400px" />
        </template>
        <template v-if="column.key === 'riskLevel'">
          <a-tag :color="getRiskColor(record.riskLevel)">
            {{ t(`audit.risk.${record.riskLevel || 'low'}`) }}
          </a-tag>
        </template>
        <template v-if="column.key === 'actions'">
          <a-button type="link" size="small" @click="showDetail(record)">
            <EyeOutlined /> {{ t('common.detail') }}
          </a-button>
        </template>
      </template>
    </a-table>

    <!-- 详情弹窗 -->
    <a-modal v-model:open="detailVisible" :title="t('audit.detail')" width="720px" :footer="null">
      <a-descriptions :column="1" bordered v-if="selectedLog">
        <a-descriptions-item :label="t('common.time')">{{ selectedLog.createdAt }}</a-descriptions-item>
        <a-descriptions-item :label="t('audit.module')">{{ selectedLog.module }}</a-descriptions-item>
        <a-descriptions-item :label="t('common.action')">{{ selectedLog.action }}</a-descriptions-item>
        <a-descriptions-item :label="t('common.user')">{{ selectedLog.userId || '-' }}</a-descriptions-item>
        <a-descriptions-item :label="t('common.ip')">{{ selectedLog.ip }}</a-descriptions-item>
        <a-descriptions-item :label="t('audit.userAgent')">
          <a-typography-text :ellipsis="{ tooltip: selectedLog.userAgent }" :content="selectedLog.userAgent || '-'" style="max-width: 500px" />
        </a-descriptions-item>
        <a-descriptions-item :label="t('audit.detail')">{{ selectedLog.detail }}</a-descriptions-item>
        <a-descriptions-item :label="t('audit.requestBody')" v-if="selectedLog.requestBody">
          <pre style="max-height: 300px; overflow: auto">{{ formatJson(selectedLog.requestBody) }}</pre>
        </a-descriptions-item>
      </a-descriptions>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, computed } from 'vue'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import { message } from 'ant-design-vue'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import { useI18n } from 'vue-i18n'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import { ExportOutlined, EyeOutlined } from '@ant-design/icons-vue'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import api from '@/api'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import type { TablePagination, TableSorter, TableChangeParams, BaseRecord, ApiResponse } from '../../types/antd'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'

const { t } = useI18n()
const loading = ref(false)
const logs = ref<any[]>([])
const filter = reactive({
  module: undefined as string | undefined,
  action: undefined as string | undefined,
  ip: '',
  dateRange: null as unknown,
})
const pagination = reactive({ current: 1, pageSize: DEFAULT_PAGE_SIZE, total: 0 })

const modules = ['auth', 'article', 'user', 'config', 'media', 'member', 'system', 'seo', 'plugin']
const actions = ['create', 'update', 'delete', 'login', 'logout', 'export', 'import', 'config_change']

const stats = reactive({ total: 0, today: 0, uniqueUsers: 0, uniqueIPs: 0 })

const detailVisible = ref(false)
const selectedLog = ref<any>(null)

const columns = computed(() => [
  { title: t('common.time'), dataIndex: 'createdAt', key: 'createdAt', width: 180 },
  { title: t('audit.module'), dataIndex: 'module', key: 'module', width: 100 },
  { title: t('common.action'), dataIndex: 'action', key: 'action', width: 120 },
  { title: t('common.user'), dataIndex: 'userId', key: 'userId', width: 100 },
  { title: t('common.ip'), dataIndex: 'ip', key: 'ip', width: 140 },
  { title: t('audit.riskLevel'), dataIndex: 'riskLevel', key: 'riskLevel', width: 100 },
  { title: t('audit.detail'), dataIndex: 'detail', key: 'detail' },
  { title: t('common.actions'), key: 'actions', width: 100 },
])

function getRiskColor(level: string) {
  switch (level) {
    case 'high': return 'red'
    case 'medium': return 'orange'
    default: return 'green'
  }
}

function formatJson(data: unknown) {
  try { return JSON.stringify(typeof data === 'string' ? JSON.parse(data) : data, null, 2) }
  catch { return String(data) }
}

onMounted(loadData)

async function loadData() {
  loading.value = true
  try {
    const params: Record<string, unknown> = { page: pagination.current, pageSize: pagination.pageSize }
    if (filter.module) params.module = filter.module
    if (filter.action) params.action = filter.action
    if (filter.ip) params.ip = filter.ip
    if (filter.dateRange) {
      params.startDate = filter.dateRange[0].format('YYYY-MM-DD')
      params.endDate = filter.dateRange[1].format('YYYY-MM-DD')
    }
    const res = await api.get('/logs', { params })
    logs.value = res.items || res.data?.items || []
    pagination.total = res.pagination?.total || res.data?.pagination?.total || 0

    // 统计
    stats.total = pagination.total
    const today = new Date().toISOString().slice(0, 10)
    stats.today = logs.value.filter((l: BaseRecord) => l.createdAt?.startsWith(today)).length
    stats.uniqueUsers = new Set(logs.value.map((l: BaseRecord) => l.userId).filter(Boolean)).size
    stats.uniqueIPs = new Set(logs.value.map((l: BaseRecord) => l.ip).filter(Boolean)).size
  } catch {
    message.error(t('audit.loadFailed'))
  } finally {
    loading.value = false
  }
}

function handleTableChange(params: TableChangeParams) {
  pagination.current = p.current
  pagination.pageSize = p.pageSize
  loadData()
}

function showDetail(record: BaseRecord) {
  selectedLog.value = record
  detailVisible.value = true
}

function exportCsv() {
  const headers = ['Time', 'Module', 'Action', 'User', 'IP', 'Detail']
  const rows = logs.value.map((l: BaseRecord) => [l.createdAt, l.module, l.action, l.userId, l.ip, l.detail].map(v => `"${(v || '').replace(/"/g, '""')}"`).join(','))
  const csv = [headers.join(','), ...rows].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
  message.success(t('common.exportSuccess'))
}
</script>
