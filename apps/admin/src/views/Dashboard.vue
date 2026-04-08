<template>
  <div>
    <h2 class="text-2xl font-bold mb-6">仪表盘</h2>
    <a-row :gutter="[16, 16]">
      <a-col :span="6" v-for="stat in stats" :key="stat.title">
        <a-card>
          <a-statistic :title="stat.title" :value="stat.value" :prefix="stat.prefix" />
        </a-card>
      </a-col>
    </a-row>

    <a-card class="mt-6" title="最近发布">
      <a-table :columns="columns" :data-source="articles" :pagination="false" size="small">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'status'">
            <a-tag :color="record.status === 1 ? 'green' : 'orange'">
              {{ record.status === 1 ? '已发布' : '草稿' }}
            </a-tag>
          </template>
        </template>
      </a-table>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, h } from 'vue'
import { FileTextOutlined, UserOutlined, ShoppingCartOutlined, MessageOutlined } from '@ant-design/icons-vue'
import api from '@/api'

const stats = ref([
  { title: '文章', value: 0, prefix: h(FileTextOutlined) },
  { title: '会员', value: 0, prefix: h(UserOutlined) },
  { title: '产品', value: 0, prefix: h(ShoppingCartOutlined) },
  { title: '询价', value: 0, prefix: h(MessageOutlined) },
])

const articles = ref([])
const columns = [
  { title: '标题', dataIndex: 'title', key: 'title' },
  { title: '状态', dataIndex: 'status', key: 'status', width: 100 },
  { title: '浏览', dataIndex: 'viewCount', key: 'viewCount', width: 80 },
  { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', width: 180 },
]

onMounted(async () => {
  try {
    const [overviewRes, articlesRes] = await Promise.all([
      api.get('/dashboard/overview'),
      api.get('/articles', { params: { pageSize: 5 } }),
    ])
    const d = overviewRes.data
    stats.value[0].value = d.articles
    stats.value[1].value = d.members
    stats.value[2].value = d.products || 0
    stats.value[3].value = d.inquiries || 0
    articles.value = articlesRes.data?.items || []
  } catch { /* 忽略 */ }
})
</script>
