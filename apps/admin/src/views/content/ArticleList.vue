<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h2 class="text-2xl font-bold">文章管理</h2>
      <a-button type="primary" @click="$router.push('/articles/create')">新建文章</a-button>
    </div>

    <div class="mb-4 flex gap-4">
      <a-input-search v-model:value="keyword" placeholder="搜索文章..." style="width: 300px" @search="fetchArticles" allow-clear />
      <a-select v-model:value="statusFilter" style="width: 120px" @change="fetchArticles" allow-clear placeholder="状态">
        <a-select-option :value="1">已发布</a-select-option>
        <a-select-option :value="0">草稿</a-select-option>
      </a-select>
    </div>

    <a-table :columns="columns" :data-source="articles" :loading="loading" :pagination="pagination"
      @change="handleTableChange" row-key="id">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'title'">
          <a @click="$router.push(`/articles/${record.id}`)" class="text-blue-600 hover:underline">
            {{ record.title }}
          </a>
        </template>
        <template v-if="column.key === 'status'">
          <a-tag :color="record.status === 1 ? 'green' : 'orange'">
            {{ record.status === 1 ? '已发布' : '草稿' }}
          </a-tag>
        </template>
        <template v-if="column.key === 'action'">
          <a-space>
            <a @click="$router.push(`/articles/${record.id}`)">编辑</a>
            <a-popconfirm title="确认删除？" @confirm="handleDelete(record.id)">
              <a class="text-red-500">删除</a>
            </a-popconfirm>
          </a-space>
        </template>
      </template>
    </a-table>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { message } from 'ant-design-vue'
import api from '@/api'

const loading = ref(false)
const articles = ref([])
const keyword = ref('')
const statusFilter = ref<number | undefined>(undefined)
const pagination = reactive({ current: 1, pageSize: 20, total: 0 })

const columns = [
  { title: '标题', dataIndex: 'title', key: 'title', ellipsis: true },
  { title: '分类', dataIndex: ['category', 'name'], key: 'category', width: 120 },
  { title: '状态', dataIndex: 'status', key: 'status', width: 100 },
  { title: '浏览', dataIndex: 'viewCount', key: 'viewCount', width: 80 },
  { title: '操作', key: 'action', width: 150, fixed: 'right' },
]

async function fetchArticles() {
  loading.value = true
  try {
    const res = await api.get('/articles', {
      params: {
        page: pagination.current,
        pageSize: pagination.pageSize,
        keyword: keyword.value || undefined,
        status: statusFilter.value,
      },
    })
    articles.value = res.data?.items || []
    pagination.total = res.data?.pagination?.total || 0
  } finally {
    loading.value = false
  }
}

async function handleDelete(id: string) {
  await api.delete(`/articles/${id}`)
  message.success('删除成功')
  fetchArticles()
}

function handleTableChange(pag: any) {
  pagination.current = pag.current
  pagination.pageSize = pag.pageSize
  fetchArticles()
}

onMounted(fetchArticles)
</script>
