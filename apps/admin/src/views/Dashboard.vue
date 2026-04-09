<template>
  <div>
    <h2 class="text-2xl font-bold mb-6">仪表盘</h2>

    <!-- 加载态：骨架屏 -->
    <template v-if="loading">
      <a-row :gutter="[16, 16]">
        <a-col :span="6" v-for="i in 4" :key="i">
          <a-card><a-skeleton :paragraph="{ rows: 2 }" active /></a-card>
        </a-col>
      </a-row>
      <a-card class="mt-6"><a-skeleton :paragraph="{ rows: 4 }" active /></a-card>
    </template>

    <!-- 错误态 -->
    <a-result v-else-if="error" status="error" title="加载失败" :sub-title="error">
      <template #extra>
        <a-button type="primary" @click="fetchData">重新加载</a-button>
      </template>
    </a-result>

    <!-- 正常态 -->
    <template v-else>
      <a-row :gutter="[16, 16]">
        <a-col :span="6" v-for="stat in stats" :key="stat.title">
          <a-card>
            <a-statistic :title="stat.title" :value="stat.value" :prefix="stat.prefix" />
          </a-card>
        </a-col>
      </a-row>

      <a-card class="mt-6" title="最近发布">
        <a-table
          :columns="columns"
          :data-source="articles"
          :pagination="false"
          size="small"
          :loading="articlesLoading"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'status'">
              <a-tag :color="record.status === 1 ? 'green' : 'orange'">
                {{ record.status === 1 ? '已发布' : '草稿' }}
              </a-tag>
            </template>
          </template>
        </a-table>
      </a-card>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, h } from 'vue'
import { FileTextOutlined, UserOutlined, ShoppingCartOutlined, MessageOutlined } from '@ant-design/icons-vue'
import api from '@/api'

const loading = ref(true)
const error = ref('')
const articlesLoading = ref(false)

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

async function fetchData() {
  loading.value = true
  error.value = ''

  try {
    const [overview, articlesData] = await Promise.all([
      api.get('/dashboard/overview'),
      api.get('/articles', { params: { pageSize: 5 } }),
    ])
    stats.value[0].value = overview.articles
    stats.value[1].value = overview.members
    stats.value[2].value = overview.products || 0
    stats.value[3].value = overview.inquiries || 0
    articles.value = articlesData?.items || []
  } catch (err: any) {
    error.value = err?.message || '无法加载仪表盘数据，请稍后重试'
  } finally {
    loading.value = false
  }
}

onMounted(fetchData)
</script>
