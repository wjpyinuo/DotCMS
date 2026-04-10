<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h2 class="text-2xl font-bold">{{ t('category.title') }}</h2>
      <a-button type="primary" @click="showModal()">{{ t('category.create') }}</a-button>
    </div>
    <a-table :columns="columns" :data-source="categories" :loading="loading" row-key="id" :pagination="false">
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
import { ref, reactive, onMounted, computed } from 'vue'
import { message } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import api from '@/api'

const { t } = useI18n()
const loading = ref(false)
const categories = ref([])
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
    const res = await api.get('/categories')
    categories.value = res.data || []
  } finally {
    loading.value = false
  }
}

function showModal(record?: unknown) {
  editingId.value = record?.id || null
  Object.assign(form, record || { name: '', slug: '', type: 'article', description: '' })
  modalVisible.value = true
}

async function handleSave() {
  if (editingId.value) {
    await api.put(`/categories/${editingId.value}`, form)
    message.success(t('category.updateSuccess'))
  } else {
    await api.post('/categories', form)
    message.success(t('category.createSuccess'))
  }
  modalVisible.value = false
  fetchCategories()
}

async function handleDelete(id: string) {
  await api.delete(`/categories/${id}`)
  message.success(t('category.deleteSuccess'))
  fetchCategories()
}

onMounted(fetchCategories)
</script>
