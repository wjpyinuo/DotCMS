<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h2 class="text-2xl font-bold">页面管理</h2>
      <a-button type="primary" @click="$router.push('/pages/create')">新建页面</a-button>
    </div>
    <a-table :columns="columns" :data-source="pages" :loading="loading" row-key="id">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'status'">
          <a-tag :color="record.status === 1 ? 'green' : 'orange'">
            {{ record.status === 1 ? '已发布' : '草稿' }}
          </a-tag>
        </template>
        <template v-if="column.key === 'action'">
          <a-space><a>编辑</a><a class="text-red-500">删除</a></a-space>
        </template>
      </template>
    </a-table>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import api from '@/api'

const loading = ref(false)
const pages = ref([])
const columns = [
  { title: '标题', dataIndex: 'title', key: 'title' },
  { title: 'Slug', dataIndex: 'slug', key: 'slug' },
  { title: '状态', dataIndex: 'status', key: 'status', width: 100 },
  { title: '操作', key: 'action', width: 150 },
]

onMounted(async () => {
  loading.value = true
  try {
    const res = await api.get('/pages')
    pages.value = res.data?.items || []
  } finally { loading.value = false }
})
</script>
