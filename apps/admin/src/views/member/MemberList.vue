<template>
  <div>
    <h2 class="text-2xl font-bold mb-6">会员管理</h2>
    <a-table :columns="columns" :data-source="members" :loading="loading" row-key="id">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'status'">
          <a-tag :color="record.status === 1 ? 'green' : 'red'">
            {{ record.status === 1 ? '正常' : '禁用' }}
          </a-tag>
        </template>
      </template>
    </a-table>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import api from '@/api'

const loading = ref(false)
const members = ref([])
const columns = [
  { title: '用户名', dataIndex: 'username', key: 'username' },
  { title: '昵称', dataIndex: 'nickname', key: 'nickname' },
  { title: '邮箱', dataIndex: 'email', key: 'email' },
  { title: '状态', dataIndex: 'status', key: 'status', width: 100 },
  { title: '注册时间', dataIndex: 'createdAt', key: 'createdAt', width: 180 },
]

onMounted(async () => {
  loading.value = true
  try {
    const res = await api.get('/auth/me') // placeholder
    // members.value = res.data?.items || []
  } finally { loading.value = false }
})
</script>
