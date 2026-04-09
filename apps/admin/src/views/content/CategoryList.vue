<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h2 class="text-2xl font-bold">分类管理</h2>
      <a-button type="primary" @click="showModal()">新建分类</a-button>
    </div>
    <a-table :columns="columns" :data-source="categories" :loading="loading" row-key="id" :pagination="false">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'action'">
          <a-space>
            <a @click="showModal(record)">编辑</a>
            <a-popconfirm title="确认删除？" @confirm="handleDelete(record.id)">
              <a class="text-red-500">删除</a>
            </a-popconfirm>
          </a-space>
        </template>
      </template>
    </a-table>
    <a-modal v-model:open="modalVisible" :title="editingId ? '编辑分类' : '新建分类'" @ok="handleSave">
      <a-form :model="form" layout="vertical">
        <a-form-item label="名称" required><a-input v-model:value="form.name" /></a-form-item>
        <a-form-item label="Slug"><a-input v-model:value="form.slug" /></a-form-item>
        <a-form-item label="类型">
          <a-select v-model:value="form.type">
            <a-select-option value="article">文章</a-select-option>
            <a-select-option value="product">产品</a-select-option>
          </a-select>
        </a-form-item>
        <a-form-item label="描述"><a-textarea v-model:value="form.description" :rows="2" /></a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { message } from 'ant-design-vue'
import api from '@/api'

const loading = ref(false)
const categories = ref([])
const modalVisible = ref(false)
const editingId = ref<string | null>(null)
const form = reactive({ name: '', slug: '', type: 'article', description: '' })

const columns = [
  { title: '名称', dataIndex: 'name', key: 'name' },
  { title: 'Slug', dataIndex: 'slug', key: 'slug' },
  { title: '类型', dataIndex: 'type', key: 'type', width: 100 },
  { title: '操作', key: 'action', width: 150 },
]

async function fetchCategories() {
  loading.value = true
  try {
    const res = await api.get('/categories')
    categories.value = res.data || []
  } finally { loading.value = false }
}

function showModal(record?: any) {
  editingId.value = record?.id || null
  Object.assign(form, record || { name: '', slug: '', type: 'article', description: '' })
  modalVisible.value = true
}

async function handleSave() {
  if (editingId.value) {
    await api.put(`/categories/${editingId.value}`, form)
    message.success('更新成功')
  } else {
    await api.post('/categories', form)
    message.success('创建成功')
  }
  modalVisible.value = false
  fetchCategories()
}

async function handleDelete(id: string) {
  await api.delete(`/categories/${id}`)
  message.success('删除成功')
  fetchCategories()
}

onMounted(fetchCategories)
</script>
