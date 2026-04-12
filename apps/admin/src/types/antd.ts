/**
 * Ant Design Vue 通用类型定义
 * 消除 Admin 前端中的 `: any` / `as any` 类型断言
 */

/** 分页参数 (Ant Design Table onChange) */
export interface TablePagination {
  current: number
  pageSize: number
  total: number
}

/** 排序参数 */
export interface TableSorter {
  field?: string
  order?: 'ascend' | 'descend' | null
}

/** Table onChange 回调参数 */
export interface TableChangeParams {
  pagination: TablePagination
  filters?: Record<string, (string | number)[] | null>
  sorter?: TableSorter | TableSorter[]
}

/** 通用记录类型 */
export interface BaseRecord {
  id: string
  createdAt?: string
  updatedAt?: string
  [key: string]: unknown
}

/** DataTable 列定义 */
export interface DataTableColumn<T = BaseRecord> {
  key: string
  title: string
  dataIndex?: string
  width?: number | string
  ellipsis?: boolean
  sorter?: boolean | ((a: T, b: T) => number)
  customRender?: (record: T) => unknown
}

/** API 响应包装 */
export interface ApiResponse<T = unknown> {
  code: number
  message?: string
  data: T
}
