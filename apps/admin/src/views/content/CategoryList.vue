<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h2 class="text-2xl font-bold">{{ t('category.title') }}</h2>
      <a-button type="primary" @click="showModal()">{{ t('category.create') }}</a-button>
    </div>
    <a-table :columns="columns" :data-source="categories" :loading="loading" row-key="id" :pagination="false" :scroll="{ x: 'max-content' }">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'action'">
          <a-space>
            <a @click="showModal(record)">{{ t('category.editAction') }}</a>
            <a-popconfirm :title="t('deleteConfirm')" @confirm="handleDelete(record.id)">
              <a class="text-red-500">{{ t('common.delete') }}</a>
            </a-popconfirm>
          </a-space>
        </template>
      </template>
    </a-table>
    <a-modal
      v-model:open="modalVisible"
      :title="editingId ? t('category.edit') : t('category.create')"
      @ok="handleSave"
    >
      <a-form :model="form" layout="vertical">
        <a-form-item :label="t('common.name')" required><a-input v-model:value="form.name" /></a-form-item>
        <a-form-item label="Slug"><a-input v-model:value="form.slug" /></a-form-item>
        <a-form-item :label="t('common.type')">
          <a-select v-model:value="form.type">
            <a-select-option value="article">{{ t('category.article') }}</a-select-option>
            <a-select-option value="product">{{ t('category.product') }}</a-select-option>
          </a-select>
        </a-form-item>
        <a-form-item :label="t('common.description')"
          ><a-textarea v-model:value="form.description" :rows="2"
        /></a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
/**
 * CategoryList — Hono RPC Client 示例
 *
 * 使用 rpcApi 进行类型安全的 API 调用：
 *   - 路径 / 参数 / 返回类型由后端 AppType 推导
 *   - 后端改接口 → 编译期报错
 *
 * 旧代码迁移对照：
 *   api.get('/categories')          → rpcApi.category.$get()
 *   api.post('/categories', body)   → rpcApi.category.$post({ json: body })
 *   api.put(`/categories/${id}`, b) → rpcApi.category[':id'].$put({ param: { id }, json: b })
 *   api.delete(`/categories/${id}`) → rpcApi.category[':id'].$delete({ param: { id } })
 */
import { ref, reactive, onMounted, computed } from 'vue'
import { message } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { rpcApi } from '@/api'
import type { TablePagination, TableSorter, TableChangeParams, BaseRecord, ApiResponse } from '../../types/antd'

const { t } = useI18n()
const loading = ref(false)
const categories = ref<any[]>([])
const modalVisible = ref(false)
const editingId = ref<string | null>(null)
const form = reactive({ name: '', slug: '', type: 'article', description: '' })

const columns = computed(() => [
  { title: t('common.name'), dataIndex: 'name', key: 'name' },
  { title: 'Slug', dataIndex: 'slug', key: 'slug' },
  { title: t('common.type'), dataIndex: 'type', key: 'type', width: 100 },
  { title: t('common.action'), key: 'action', width: 150 },
])

async function fetchCategories() {
  loading.value = true
  try {
    const res = await rpcApi.category.$get()
    categories.value = (res as ApiResponse)?.data ?? res ?? []
  } finally {
    loading.value = false
  }
}

function showModal(record?: BaseRecord) {
  editingId.value = record?.id || null
  Object.assign(form, record || { name: '', slug: '', type: 'article', description: '' })
  modalVisible.value = true
}

async function handleSave() {
  if (editingId.value) {
    await rpcApi.category[':id'].$put({
      param: { id: editingId.value },
      json: form,
    })
    message.success(t('category.updateSuccess'))
  } else {
    await rpcApi.category.$post({ json: form })
    message.success(t('category.createSuccess'))
  }
  modalVisible.value = false
  fetchCategories()
}

async function handleDelete(id: string) {
  await rpcApi.category[':id'].$delete({ param: { id } })
  message.success(t('category.deleteSuccess'))
  fetchCategories()
}

onMounted(fetchCategories)
</script>
