<template>
  <div>
    <div class="flex justify-between items-center mb-6">
      <h2 class="text-2xl font-bold">导航管理</h2>
      <a-button type="primary" @click="showModal()">新建导航</a-button>
    </div>

    <a-table :columns="columns" :data-source="navigations" :loading="loading" row-key="id">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'location'">
          <a-tag :color="record.location === 'header' ? 'blue' : 'green'">
            {{ record.location === 'header' ? '顶部' : '底部' }}
          </a-tag>
        </template>
        <template v-if="column.key === 'items'">
          {{ JSON.parse(record.items || '[]').length }} 个链接
        </template>
        <template v-if="column.key === 'action'">
          <a-space>
            <a-button type="link" size="small" @click="showModal(record)">编辑</a-button>
            <a-popconfirm title="确定删除？" @confirm="handleDelete(record.id)">
              <a-button type="link" size="small" danger>删除</a-button>
            </a-popconfirm>
          </a-space>
        </template>
      </template>
    </a-table>

    <!-- 编辑弹窗 -->
    <a-modal v-model:open="modalVisible" :title="editingId ? '编辑导航' : '新建导航'" @ok="handleSave" :confirm-loading="saving">
      <a-form :model="form" layout="vertical">
        <a-form-item label="导航名称" required>
          <a-input v-model:value="form.name" placeholder="如：顶部导航" />
        </a-form-item>
        <a-form-item label="位置" required>
          <a-select v-model:value="form.location" :options="[{ label: '顶部', value: 'header' }, { label: '底部', value: 'footer' }]" />
        </a-form-item>
        <a-form-item label="链接列表">
          <div v-for="(item, index) in navItems" :key="index" class="flex gap-2 mb-2">
            <a-input v-model:value="item.label" placeholder="名称" class="flex-1" />
            <a-input v-model:value="item.url" placeholder="URL" class="flex-1" />
            <a-button type="text" danger @click="navItems.splice(index, 1)">删除</a-button>
          </div>
          <a-button type="dashed" block @click="navItems.push({ label: '', url: '' })">添加链接</a-button>
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { message } from 'ant-design-vue'
import api from '@/api'

interface NavItem { label: string; url: string }

const loading = ref(false)
const saving = ref(false)
const modalVisible = ref(false)
const editingId = ref<string | null>(null)
const navigations = ref<any[]>([])
const navItems = ref<NavItem[]>([])

const form = reactive({ name: '', location: 'header' })

const columns = [
  { title: '名称', dataIndex: 'name', key: 'name' },
  { title: '位置', dataIndex: 'location', key: 'location', width: 100 },
  { title: '链接数', key: 'items', width: 100 },
  { title: '更新时间', dataIndex: 'updatedAt', key: 'updatedAt', width: 180 },
  { title: '操作', key: 'action', width: 160 },
]

onMounted(loadData)

async function loadData() {
  loading.value = true
  try {
    navigations.value = await api.get('/navigations')
  } catch { message.error('加载失败') }
  finally { loading.value = false }
}

function showModal(record?: any) {
  if (record) {
    editingId.value = record.id
    form.name = record.name
    form.location = record.location
    navItems.value = JSON.parse(record.items || '[]')
  } else {
    editingId.value = null
    form.name = ''
    form.location = 'header'
    navItems.value = [{ label: '首页', url: '/' }]
  }
  modalVisible.value = true
}

async function handleSave() {
  if (!form.name) return message.warning('请输入导航名称')
  saving.value = true
  try {
    const data = { ...form, items: JSON.stringify(navItems.value) }
    if (editingId.value) {
      await api.put(`/navigations/${editingId.value}`, data)
    } else {
      await api.post('/navigations', data)
    }
    message.success('保存成功')
    modalVisible.value = false
    loadData()
  } catch { message.error('保存失败') }
  finally { saving.value = false }
}

async function handleDelete(id: string) {
  try {
    await api.delete(`/navigations/${id}`)
    message.success('删除成功')
    loadData()
  } catch { message.error('删除失败') }
}
</script>
