<template>
  <a-table
    :columns="columns"
    :data-source="data"
    :loading="loading"
    :row-key="rowKey"
    :pagination="mergedPagination"
    :scroll="scroll"
    :row-selection="rowSelection"
    @change="handleChange"
  >
    <!-- 透传所有 slot -->
    <template v-for="(_, name) of $slots" #[name]="slotData">
      <slot :name="name" v-bind="slotData || {}" />
    </template>
  </a-table>
</template>

<script setup lang="ts">
/**
 * DataTable — 业务表格封装
 *
 * 统一 Ant Design Vue a-table 的常用配置，
 * 降低直接依赖，未来换框架只需改此组件。
 *
 * 使用方式：
 *   <DataTable :columns="cols" :data="list" :loading="loading" />
 */
import { computed } from 'vue'
import type { TablePagination, TableSorter, TableChangeParams, BaseRecord, ApiResponse } from '../../types/antd'

interface Column {
  title: string
  dataIndex?: string
  key?: string
  width?: number | string
  align?: 'left' | 'center' | 'right'
  sorter?: boolean | ((a: BaseRecord, b: BaseRecord) => number)
  customRender?: (record: BaseRecord) => any
  [key: string]: unknown
}

interface PaginationConfig {
  current?: number
  pageSize?: number
  total?: number
  showSizeChanger?: boolean
  showTotal?: (total: number) => string
}

type RowKey = string | ((record: BaseRecord) => string)

const props = withDefaults(defineProps<{
  /** 列定义 */
  columns: Column[]
  /** 数据源 */
  data: BaseRecord[]
  /** 加载状态 */
  loading?: boolean
  /** 行 key 字段 */
  rowKey?: RowKey
  /** 分页配置（false 禁用） */
  pagination?: PaginationConfig | false
  /** 滚动配置 */
  scroll?: { x?: number | string; y?: number | string }
  /** 行选择配置 */
  rowSelection?: Record<string, any> | null
}>(), {
  loading: false,
  rowKey: 'id',
  pagination: undefined,
  scroll: undefined,
  rowSelection: null,
})

const emit = defineEmits<{
  change: [pagination: TablePagination, filters: Record<string, unknown> | null, sorter: TableSorter | TableSorter[]]
}>()

const mergedPagination = computed(() => {
  if (props.pagination === false) return false
  return {
    showSizeChanger: true,
    showTotal: (total: number) => `共 ${total} 条`,
    ...props.pagination,
  }
})

function handleChange(pagination: TablePagination, filters: Record<string, unknown> | null, sorter: TableSorter | TableSorter[]) {
  emit('change', pagination, filters, sorter)
}
</script>
